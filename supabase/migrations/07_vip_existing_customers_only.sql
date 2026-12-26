-- ============================================================================
-- Migration 07: VIP Broadcast Coupons Restricted to Customers Existing Before Campaign Launch
-- Run this script in Supabase SQL Editor AFTER 06_vip_broadcast_coupon_guard.sql
-- Idempotent, no table structure or data modifications
-- ============================================================================

CREATE OR REPLACE FUNCTION public.place_order_atomic(
  p_order_id TEXT,
  p_idempotency_key TEXT,
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_city TEXT,
  p_district TEXT,
  p_street TEXT,
  p_notes TEXT,
  p_is_gift BOOLEAN,
  p_recipient_name TEXT,
  p_gift_message TEXT,
  p_items JSONB,
  p_subtotal NUMERIC,
  p_delivery_fee NUMERIC,
  p_payment_method TEXT,
  p_coupon_code TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.orders%ROWTYPE;
  v_coupon public.coupons%ROWTYPE;
  v_clean_code TEXT;
  v_norm_phone TEXT;
  v_used_before BOOLEAN := FALSE;
  v_has_prior_order BOOLEAN := FALSE;
  v_discount NUMERIC := 0;
  v_applied_code TEXT := NULL;
  v_final_total NUMERIC := 0;
  v_is_single_use BOOLEAN := FALSE;
  v_new_used_count INTEGER := 0;
  v_final_notes TEXT;
BEGIN
  -- A. Check Idempotency first
  IF p_idempotency_key IS NOT NULL AND length(trim(p_idempotency_key)) > 0 THEN
    SELECT * INTO v_existing
    FROM public.orders
    WHERE idempotency_key = trim(p_idempotency_key)
    LIMIT 1;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'already_exists', true,
        'order_id', v_existing.id,
        'subtotal', v_existing.subtotal,
        'discount', COALESCE(v_existing.discount_amount, 0),
        'delivery_fee', COALESCE(v_existing.delivery_fee, 0),
        'final_total', v_existing.total_amount,
        'items', v_existing.items
      );
    END IF;
  END IF;

  v_norm_phone := public.normalize_sa_phone(p_customer_phone);
  v_clean_code := NULLIF(UPPER(TRIM(COALESCE(p_coupon_code, ''))), '');

  -- B. Strict Atomic Coupon Verification & Redemption with Row-Level Lock (FOR UPDATE)
  IF v_clean_code IS NOT NULL THEN
    SELECT * INTO v_coupon
    FROM public.coupons
    WHERE UPPER(TRIM(code)) = v_clean_code
    FOR UPDATE;

    IF NOT FOUND OR COALESCE(v_coupon.is_active, true) = false OR COALESCE(v_coupon.is_used, false) = true THEN
      RAISE EXCEPTION 'COUPON_INVALID: كود الخصم غير صالح أو تم إيقافه.';
    END IF;

    -- VIP Broadcast Guard: broadcast coupons require at least one prior non-cancelled order created BEFORE the coupon
    IF v_coupon.is_broadcast IS TRUE THEN
      SELECT EXISTS (
        SELECT 1
        FROM public.orders o
        WHERE public.normalize_sa_phone(o.customer_phone) = v_norm_phone
          AND COALESCE(o.status, '') <> 'cancelled'
          AND o.created_at < v_coupon.created_at
      ) INTO v_has_prior_order;

      IF NOT v_has_prior_order THEN
        RAISE EXCEPTION 'COUPON_INVALID: عذراً، هذا الكوبون مخصص للعملاء المسجلين قبل إطلاق هذا العرض فقط.';
      END IF;
    END IF;

    -- Check expiration
    IF v_coupon.expires_at IS NOT NULL AND v_coupon.expires_at < NOW() THEN
      RAISE EXCEPTION 'COUPON_INVALID: عذراً، انتهت صلاحية هذا الكود الترويجي.';
    END IF;

    -- Check max_uses
    IF v_coupon.max_uses IS NOT NULL AND COALESCE(v_coupon.used_count, 0) >= v_coupon.max_uses THEN
      RAISE EXCEPTION 'COUPON_INVALID: عذراً، وصل هذا الكوبون للحد الأقصى من الاستخدام.';
    END IF;

    -- Check min_order_amount
    IF v_coupon.min_order_amount IS NOT NULL AND p_subtotal < v_coupon.min_order_amount THEN
      RAISE EXCEPTION 'COUPON_INVALID: قيمة السلة أقل من الحد الأدنى المطلوب لتفعيل هذا الكود (% ر.س).', v_coupon.min_order_amount;
    END IF;

    -- Check one_per_customer (checks both coupon_code column and legacy notes tag)
    IF COALESCE(v_coupon.one_per_customer, false) = true THEN
      SELECT EXISTS (
        SELECT 1
        FROM public.orders o
        WHERE public.normalize_sa_phone(o.customer_phone) = v_norm_phone
          AND (
            UPPER(TRIM(COALESCE(o.coupon_code, ''))) = v_clean_code
            OR COALESCE(o.notes, '') ILIKE ('%[Coupon: ' || v_clean_code || ']%')
          )
      ) INTO v_used_before;

      IF v_used_before THEN
        RAISE EXCEPTION 'COUPON_INVALID: تم استخدام هذا الكود الترويجي مسبقاً بهذا الرقم.';
      END IF;
    END IF;

    v_discount := ROUND((p_subtotal * LEAST(100, GREATEST(0, COALESCE(v_coupon.discount_percent, 0)))) / 100.0, 2);
    v_applied_code := v_coupon.code;
    -- Single-use applies strictly to loyalty coupons (LOYAL-%) or coupons with max_uses = 1
    v_is_single_use := (v_clean_code LIKE 'LOYAL-%' OR v_coupon.max_uses = 1);
    v_new_used_count := COALESCE(v_coupon.used_count, 0) + 1;

    UPDATE public.coupons
    SET
      used_count = v_new_used_count,
      is_used = CASE
        WHEN v_is_single_use THEN true
        WHEN v_coupon.max_uses IS NOT NULL AND v_new_used_count >= v_coupon.max_uses THEN true
        ELSE COALESCE(is_used, false)
      END,
      is_active = CASE
        WHEN v_is_single_use THEN false
        WHEN v_coupon.max_uses IS NOT NULL AND v_new_used_count >= v_coupon.max_uses THEN false
        ELSE is_active
      END
    WHERE id = v_coupon.id;
  END IF;

  -- C. Final totals & notes
  v_final_total := GREATEST(0, ROUND(p_subtotal + p_delivery_fee - v_discount, 2));
  v_final_notes := p_notes;
  IF v_applied_code IS NOT NULL THEN
    v_final_notes := concat_ws(' | ', NULLIF(v_final_notes, ''), '[Coupon: ' || v_applied_code || ']');
  END IF;

  -- D. Insert order (rolls back coupon update automatically on any error)
  INSERT INTO public.orders (
    id,
    idempotency_key,
    coupon_code,
    customer_name,
    customer_phone,
    city,
    district,
    street,
    notes,
    is_gift,
    recipient_name,
    gift_message,
    items,
    subtotal,
    discount_amount,
    delivery_fee,
    total_amount,
    payment_method,
    status
  ) VALUES (
    p_order_id,
    NULLIF(trim(COALESCE(p_idempotency_key, '')), ''),
    v_applied_code,
    p_customer_name,
    p_customer_phone,
    p_city,
    p_district,
    p_street,
    v_final_notes,
    p_is_gift,
    p_recipient_name,
    p_gift_message,
    p_items,
    ROUND(p_subtotal, 2),
    v_discount,
    ROUND(p_delivery_fee, 2),
    v_final_total,
    p_payment_method,
    'pending'
  );

  RETURN jsonb_build_object(
    'already_exists', false,
    'order_id', p_order_id,
    'subtotal', ROUND(p_subtotal, 2),
    'discount', v_discount,
    'delivery_fee', ROUND(p_delivery_fee, 2),
    'final_total', v_final_total,
    'items', p_items
  );
EXCEPTION
  WHEN unique_violation THEN
    -- Handle concurrent duplicate submission with same idempotency_key
    IF p_idempotency_key IS NOT NULL AND length(trim(p_idempotency_key)) > 0 THEN
      SELECT * INTO v_existing
      FROM public.orders
      WHERE idempotency_key = trim(p_idempotency_key)
      LIMIT 1;

      IF FOUND THEN
        RETURN jsonb_build_object(
          'already_exists', true,
          'order_id', v_existing.id,
          'subtotal', v_existing.subtotal,
          'discount', COALESCE(v_existing.discount_amount, 0),
          'delivery_fee', COALESCE(v_existing.delivery_fee, 0),
          'final_total', v_existing.total_amount,
          'items', v_existing.items
        );
      END IF;
    END IF;
    RAISE;
END;
$$;

-- Restrict RPC execution strictly to server (service_role)
REVOKE ALL ON FUNCTION public.place_order_atomic(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT, JSONB, NUMERIC, NUMERIC, TEXT, TEXT
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.place_order_atomic(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT, JSONB, NUMERIC, NUMERIC, TEXT, TEXT
) TO service_role;
