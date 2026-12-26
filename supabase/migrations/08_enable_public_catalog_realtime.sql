-- تفعيل التحديث اللحظي (Supabase Realtime) لجداول الكتالوج العامة فقط
-- يُمنع إضافة أي جدول خاص محمي بـ RLS (مثل orders أو coupons) إلى هذه القائمة
-- هذا الملف قابل لإعادة التشغيل بأمان (Idempotent)

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.products;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.categories;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.banners;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
