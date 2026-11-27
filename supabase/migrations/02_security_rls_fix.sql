-- ============================================================================
-- Migration 02: Strict Row Level Security (RLS), Loyalty Redemptions & Public Views
-- Run this script in Supabase SQL Editor AFTER 01_orders_pricing_fix.sql
-- ============================================================================

-- 1. Create loyalty_redemptions table (server-side source of truth for spent points)
CREATE TABLE IF NOT EXISTS public.loyalty_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_phone TEXT NOT NULL,
  normalized_phone TEXT NOT NULL,
  reward_id TEXT NOT NULL,
  points_spent INTEGER NOT NULL CHECK (points_spent > 0),
  coupon_code TEXT NOT NULL UNIQUE,
  discount_percent INTEGER NOT NULL CHECK (discount_percent BETWEEN 1 AND 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loyalty_redemptions_norm_phone
  ON public.loyalty_redemptions (normalized_phone, created_at DESC);

-- Ensure reviews.is_approved exists before creating index and public_reviews view
ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS is_approved BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_reviews_product_approved
  ON public.reviews (product_id, is_approved, created_at DESC);

-- 2. Safe public View for approved reviews (NEVER exposes customer_phone)
CREATE OR REPLACE VIEW public.public_reviews AS
SELECT
  id,
  product_id,
  customer_name,
  rating,
  comment,
  created_at
FROM public.reviews
WHERE COALESCE(is_approved, true) = true;

GRANT SELECT ON public.public_reviews TO anon, authenticated;

-- 3. Atomic Loyalty Reward Redemption RPC (prevents double-spend & localStorage bypass)
CREATE OR REPLACE FUNCTION public.redeem_loyalty_reward_atomic(
  p_phone TEXT,
  p_reward_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_norm_phone TEXT;
  v_reward RECORD;
  v_rate NUMERIC := 10;
  v_earned INTEGER := 0;
  v_spent INTEGER := 0;
  v_available INTEGER := 0;
  v_code TEXT;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  v_norm_phone := public.normalize_sa_phone(p_phone);
  IF length(v_norm_phone) < 9 THEN
    RETURN jsonb_build_object('success', false, 'error', 'رقم الجوال غير صالح.');
  END IF;

  -- Transaction-scoped advisory lock per customer phone to prevent concurrent double-redemption
  PERFORM pg_advisory_xact_lock(hashtext('loyalty:' || v_norm_phone));

  -- Fetch target reward
  SELECT id::text AS id, discount_percent, points_required
  INTO v_reward
  FROM public.loyalty_rewards
  WHERE id::text = trim(p_reward_id)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'المكافأة المطلوبة غير موجودة.');
  END IF;

  -- Fetch points_per_sar rate
  SELECT COALESCE(points_per_sar, 10)
  INTO v_rate
  FROM public.store_settings
  WHERE id = 'loyalty'
  LIMIT 1;

  -- Calculate earned points from completed orders
  SELECT COALESCE(SUM(FLOOR(COALESCE(NULLIF(subtotal, 0), total_amount, 0) * v_rate)), 0)::INTEGER
  INTO v_earned
  FROM public.orders
  WHERE status = 'completed'
    AND public.normalize_sa_phone(customer_phone) = v_norm_phone;

  -- Calculate already spent points from server-side redemptions table
  SELECT COALESCE(SUM(points_spent), 0)::INTEGER
  INTO v_spent
  FROM public.loyalty_redemptions
  WHERE normalized_phone = v_norm_phone;

  v_available := GREATEST(0, v_earned - v_spent);

  IF v_available < v_reward.points_required THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'رصيد نقاطك غير كافٍ لهذا الخصم ❌',
      'available_points', v_available
    );
  END IF;

  -- Generate unguessable single-use coupon code
  v_code := 'LOYAL-' || v_reward.discount_percent::text || '-' || UPPER(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  -- Insert single-use coupon
  INSERT INTO public.coupons (
    code,
    discount_percent,
    max_uses,
    used_count,
    is_used,
    is_active,
    is_broadcast
  ) VALUES (
    v_code,
    v_reward.discount_percent,
    1,
    0,
    false,
    true,
    false
  );

  -- Record redemption atomically
  INSERT INTO public.loyalty_redemptions (
    customer_phone,
    normalized_phone,
    reward_id,
    points_spent,
    coupon_code,
    discount_percent,
    created_at
  ) VALUES (
    trim(p_phone),
    v_norm_phone,
    v_reward.id,
    v_reward.points_required,
    v_code,
    v_reward.discount_percent,
    v_now
  );

  RETURN jsonb_build_object(
    'success', true,
    'code', v_code,
    'discount_percent', v_reward.discount_percent,
    'remaining_points', GREATEST(0, v_available - v_reward.points_required),
    'created_at', v_now
  );
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_loyalty_reward_atomic(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_loyalty_reward_atomic(TEXT, TEXT) TO service_role;

-- ============================================================================
-- 4. Enable Strict Row Level Security (RLS) on ALL Tables
--    - Drops all existing permissive policies cleanly
--    - Grants anon SELECT ONLY on public catalog tables
--    - Blocks ALL anon/authenticated INSERT, UPDATE, DELETE across every table
--    - Blocks ALL anon/authenticated SELECT on sensitive tables (orders, coupons,
--      reviews base table, admins, loyalty_redemptions, customers)
--    - Server API routes use SUPABASE_SERVICE_ROLE_KEY which bypasses RLS safely
-- ============================================================================

DO $$
DECLARE
  v_table TEXT;
  v_policy RECORD;
  v_all_tables TEXT[] := ARRAY[
    'products',
    'categories',
    'banners',
    'custom_box_tiers',
    'box_builder_settings',
    'loyalty_rewards',
    'store_settings',
    'orders',
    'coupons',
    'reviews',
    'admins',
    'loyalty_redemptions',
    'customers'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_all_tables LOOP
    IF to_regclass('public.' || v_table) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_table);

      -- Remove any existing policies on this table to avoid leftover permissive rules
      FOR v_policy IN
        SELECT policyname
        FROM pg_policies
        WHERE schemaname = 'public' AND tablename = v_table
      LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_policy.policyname, v_table);
      END LOOP;

      -- Revoke direct write privileges from anon and authenticated roles
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE ON public.%I FROM anon, authenticated', v_table);
    END IF;
  END LOOP;
END;
$$;

-- 5. Public Read-Only Catalog Policies (SELECT only for anon/authenticated)
CREATE POLICY "public_select_products"
  ON public.products
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "public_select_categories"
  ON public.categories
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "public_select_banners"
  ON public.banners
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "public_select_active_box_tiers"
  ON public.custom_box_tiers
  FOR SELECT
  TO anon, authenticated
  USING (COALESCE(is_active, true) = true);

CREATE POLICY "public_select_box_builder_settings"
  ON public.box_builder_settings
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "public_select_loyalty_rewards"
  ON public.loyalty_rewards
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "public_select_store_settings"
  ON public.store_settings
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- 6. Sensitive tables have ZERO policies for anon/authenticated => DENY ALL by default:
--    - public.orders (accessed only via /api/orders, /api/orders/track, /api/admin/orders)
--    - public.coupons (accessed only via /api/coupons/*, /api/orders, /api/rewards, /api/admin/coupons)
--    - public.reviews (public reads go through public.public_reviews view / /api/reviews; admin via /api/admin/reviews)
--    - public.admins (server-only)
--    - public.loyalty_redemptions (server-only)
--    - public.customers (if present, server-only)
-- Also revoke direct SELECT on sensitive tables for defense in depth
DO $$
DECLARE
  v_sensitive TEXT;
  v_sensitive_tables TEXT[] := ARRAY[
    'orders',
    'coupons',
    'reviews',
    'admins',
    'loyalty_redemptions',
    'customers'
  ];
BEGIN
  FOREACH v_sensitive IN ARRAY v_sensitive_tables LOOP
    IF to_regclass('public.' || v_sensitive) IS NOT NULL THEN
      EXECUTE format('REVOKE SELECT ON public.%I FROM anon, authenticated', v_sensitive);
    END IF;
  END LOOP;
END;
$$;
