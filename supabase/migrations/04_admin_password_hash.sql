-- ============================================================================
-- Migration 04: Add password_hash column to public.admins for secure DB-backed
--               admin password rotation from /admin dashboard
-- ============================================================================

ALTER TABLE public.admins
  ADD COLUMN IF NOT EXISTS password_hash TEXT;

-- Ensure strict RLS & zero access for anon/authenticated on public.admins
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admins FROM anon, authenticated;
