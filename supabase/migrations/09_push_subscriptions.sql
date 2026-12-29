-- ============================================================================
-- Migration 09: Web Push Subscriptions Table (Strict RLS — Server service_role Only)
-- Idempotent migration for real Web Push notifications & App Badging
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role TEXT NOT NULL CHECK (role IN ('admin', 'customer')),
  phone TEXT NULL,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_role
  ON public.push_subscriptions (role);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_phone
  ON public.push_subscriptions (phone)
  WHERE phone IS NOT NULL;

-- تفعيل RLS بالكامل بدون أي سياسة لـ anon أو authenticated (الوصول عبر service_role فقط)
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.push_subscriptions FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.push_subscriptions TO service_role;
