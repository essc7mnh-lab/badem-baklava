import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY environment variables."
  );
}

/**
 * عميل المتصفح العام (Public Read-Only Catalog Client).
 * محصور بقراءة جداول الكتالوج العامة فقط وفق سياسات RLS الصارمة.
 * جميع عمليات الإدارة والطلبات والكوبونات والولاء والتقييمات تمر حصراً عبر السيرفر (API Routes).
 */
export const supabase = createClient(supabaseUrl, supabaseAnonKey);
