-- ============================================================================
-- Migration 03: Performance & High-Concurrency Database Indexes
-- Run this script in Supabase SQL Editor (safe & idempotent with IF NOT EXISTS)
-- ============================================================================

-- 1. Orders indexes (status filtering, pagination, phone lookup, revenue aggregation)
CREATE INDEX IF NOT EXISTS idx_orders_status_created_at
  ON public.orders (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_created_at_desc
  ON public.orders (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_customer_phone_status
  ON public.orders (customer_phone, status);

CREATE INDEX IF NOT EXISTS idx_orders_coupon_code
  ON public.orders (coupon_code)
  WHERE coupon_code IS NOT NULL;

-- 2. Reviews indexes (product page approved reviews, admin pagination & filtering, spam limit check)
ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS is_approved BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_reviews_product_approved_created
  ON public.reviews (product_id, is_approved, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reviews_product_phone
  ON public.reviews (product_id, customer_phone);

CREATE INDEX IF NOT EXISTS idx_reviews_rating_approved_created
  ON public.reviews (rating, is_approved, created_at DESC);

-- 3. Products & Catalog indexes (storefront ISR & category filtering)
CREATE INDEX IF NOT EXISTS idx_products_category_available_created
  ON public.products (category_slug, is_available, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_categories_sort_order
  ON public.categories (sort_order ASC);

CREATE INDEX IF NOT EXISTS idx_banners_created_at_desc
  ON public.banners (created_at DESC);

-- 4. Coupons indexes (fast validation & broadcast queries)
CREATE INDEX IF NOT EXISTS idx_coupons_active_broadcast_created
  ON public.coupons (is_active, is_broadcast, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_coupons_code_upper
  ON public.coupons (UPPER(TRIM(code)));

-- 5. Loyalty redemptions index (fast points balance lookup per customer)
CREATE INDEX IF NOT EXISTS idx_loyalty_redemptions_norm_phone_created
  ON public.loyalty_redemptions (normalized_phone, created_at DESC);
