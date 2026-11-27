import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_MAX_AGE,
  signAdminToken,
} from "@/lib/adminAuth";
import { verifyScryptPassword } from "@/lib/adminPassword";
import { checkRateLimit, RATE_LIMITS, rateLimitExceededResponse } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
  try {
    const rl = await checkRateLimit(req, RATE_LIMITS.adminLogin);
    if (!rl.allowed) {
      return rateLimitExceededResponse(
        rl.retryAfterSeconds,
        "تم تجاوز عدد محاولات تسجيل الدخول المسموحة. يرجى الانتظار ثم المحاولة مجدداً."
      );
    }

    const body = (await req.json()) as { username?: string; password?: string };
    const cleanUser = body.username?.trim() || "";
    const cleanPass = body.password?.trim() || "";

    if (!cleanUser || !cleanPass) {
      return NextResponse.json(
        { error: "يرجى إدخال اسم المستخدم وكلمة المرور." },
        { status: 400 }
      );
    }

    const envPasswordHash = process.env.ADMIN_PASSWORD_HASH?.trim();
    const envAdminUsername = process.env.ADMIN_USERNAME?.trim();
    const supabase = getSupabaseAdmin();

    // 1. جلب بيانات المدير (مع password_hash إن وُجد في قاعدة البيانات)
    let dbAdmin: { username?: string; password_hash?: string | null } | null = null;
    const { data: adminWithHash, error: hashErr } = await supabase
      .from("admins")
      .select("username, password_hash")
      .ilike("username", cleanUser)
      .maybeSingle();

    if (hashErr && hashErr.code === "42703") {
      // توافق مؤقت قبل تشغيل الهجرة 04_admin_password_hash.sql
      const { data: adminBasic } = await supabase
        .from("admins")
        .select("username")
        .ilike("username", cleanUser)
        .maybeSingle();
      dbAdmin = adminBasic ? { username: adminBasic.username, password_hash: null } : null;
    } else if (!hashErr && adminWithHash) {
      dbAdmin = adminWithHash;
    }

    const isUsernameValid = envAdminUsername
      ? cleanUser.toLowerCase() === envAdminUsername.toLowerCase()
      : Boolean(dbAdmin?.username);

    // 2. الأولوية لـ admins.password_hash في قاعدة البيانات، وإذا كان فارغاً يُرجع إلى ADMIN_PASSWORD_HASH
    const activeHash = dbAdmin?.password_hash?.trim() || envPasswordHash;

    if (!activeHash) {
      console.error("Neither admins.password_hash nor ADMIN_PASSWORD_HASH is configured.");
      return NextResponse.json(
        { error: "إعدادات أمان لوحة التحكم غير مكتملة على السيرفر." },
        { status: 500 }
      );
    }

    // 3. التحقق الآمن عبر scrypt + timingSafeEqual
    const isPasswordValid = verifyScryptPassword(cleanPass, activeHash);

    if (!isUsernameValid || !isPasswordValid) {
      return NextResponse.json(
        { error: "اسم المستخدم أو كلمة المرور غير صحيحة." },
        { status: 401 }
      );
    }

    // 4. توليد توكن جلسة موقّع بـ HMAC-SHA256 وتخزينه في كوكي HttpOnly
    const canonicalUsername = dbAdmin?.username || cleanUser;
    const signedToken = await signAdminToken(canonicalUsername);
    const cookieStore = await cookies();
    cookieStore.set(ADMIN_SESSION_COOKIE, signedToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: ADMIN_SESSION_MAX_AGE,
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error("Admin login error:", err);
    return NextResponse.json(
      { error: "حدث خطأ غير متوقع أثناء تسجيل الدخول." },
      { status: 500 }
    );
  }
}
