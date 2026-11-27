-- ============================================================================
-- Migration 01: Orders Pricing Integrity, Atomic Coupons & Idempotency
-- Run this script in Supabase SQL Editor (idempotent & safe to re-run)
-- ============================================================================

-- 1. Add idempotency_key and coupon_code columns to orders (if not present)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS coupon_code TEXT;

-- 2. Unique partial index for Idempotency (prevents duplicate orders on retries/double-submit)
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency_key_unique
  ON public.orders (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- 3. Performance & lookup indexes for orders and coupons
CREATE INDEX IF NOT EXISTS idx_orders_customer_phone_coupon
  ON public.orders (customer_phone, coupon_code)
  WHERE coupon_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_customer_phone_status
  ON public.orders (customer_phone, status);

CREATE INDEX IF NOT EXISTS idx_orders_created_at_desc
  ON public.orders (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_coupons_code_upper
  ON public.coupons (UPPER(TRIM(code)));

-- 4. Phone normalization helper (matches 05XXXXXXXX / +9665XXXXXXXX / 5XXXXXXXX consistently)
CREATE OR REPLACE FUNCTION public.normalize_sa_phone(p_phone TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_digits TEXT;
BEGIN
  v_digits := regexp_replace(COALESCE(p_phone, ''), '[^0-9]', '', 'g');
  IF v_digits LIKE '00966%' THEN
    v_digits := '0' || substr(v_digits, 6);
  ELSIF v_digits LIKE '966%' THEN
    v_digits := '0' || substr(v_digits, 4);
  ELSIF v_digits LIKE '5%' AND length(v_digits) = 9 THEN
    v_digits := '0' || v_digits;
  END IF;
  RETURN v_digits;
END;
$$;

-- 5. Atomic Order Creation + Coupon Redemption RPC (ACID Transaction)
--    - Handles idempotency atomically
--    - Locks coupon row with FOR UPDATE to eliminate TOCTOU race conditions
--    - Automatically rolls back coupon update if order insertion fails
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

  -- B. Atomic Coupon Verification & Redemption with Row-Level Lock (FOR UPDATE)
  IF v_clean_code IS NOT NULL THEN
    SELECT * INTO v_coupon
    FROM public.coupons
    WHERE UPPER(TRIM(code)) = v_clean_code
    FOR UPDATE;

    IF FOUND AND COALESCE(v_coupon.is_active, true) = true AND COALESCE(v_coupon.is_used, false) = false THEN
      -- Check expiration
      IF v_coupon.expires_at IS NULL OR v_coupon.expires_at >= NOW() THEN
        -- Check max_uses
        IF v_coupon.max_uses IS NULL OR COALESCE(v_coupon.used_count, 0) < v_coupon.max_uses THEN
          -- Check min_order_amount
          IF v_coupon.min_order_amount IS NULL OR p_subtotal >= v_coupon.min_order_amount THEN
            -- Check one_per_customer (checks both new coupon_code column and legacy notes tag)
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
            END IF;

            IF NOT v_used_before THEN
              v_discount := ROUND((p_subtotal * LEAST(100, GREATEST(0, COALESCE(v_coupon.discount_percent, 0)))) / 100.0, 2);
              v_applied_code := v_coupon.code;
              v_is_single_use := (v_clean_code LIKE 'BADEM-%' OR v_clean_code LIKE 'LOYAL-%');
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
          END IF;
        END IF;
      END IF;
    END IF;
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
