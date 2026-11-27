import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/adminAuth";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { hashScryptPassword, verifyScryptPassword } from "@/lib/adminPassword";
import { checkRateLimit, RATE_LIMITS, rateLimitExceededResponse } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
  const rl = await checkRateLimit(req, RATE_LIMITS.adminLogin);
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  const session = await verifyAdminSession(req);
  if (!session) {
    return NextResponse.json({ error: "غير مصرح بالوصول." }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      currentPassword?: string;
      newPassword?: string;
      confirmPassword?: string;
    };

    const currentPassword = body.currentPassword?.trim() || "";
    const newPassword = body.newPassword?.trim() || "";
    const confirmPassword = body.confirmPassword?.trim() || "";

    if (!currentPassword || !newPassword || !confirmPassword) {
      return NextResponse.json({ error: "يرجى تعبئة جميع الحقول المطلوبة." }, { status: 400 });
    }

    if (newPassword.length < 8) {
      return NextResponse.json(
        { error: "يجب أن لا تقل كلمة المرور الجديدة عن 8 أحرف." },
        { status: 400 }
      );
    }

    if (newPassword.length > 128) {
      return NextResponse.json(
        { error: "كلمة المرور الجديدة طويلة جداً." },
        { status: 400 }
      );
    }

    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { error: "كلمة المرور الجديدة وتأكيدها غير متطابقتين." },
        { status: 400 }
      );
    }

    if (currentPassword === newPassword) {
      return NextResponse.json(
        { error: "يجب أن تكون كلمة المرور الجديدة مختلفة عن الحالية." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: adminRow, error: fetchErr } = await supabase
      .from("admins")
      .select("id, username, password_hash")
      .ilike("username", session.sub)
      .maybeSingle();

    if (fetchErr) {
      if (fetchErr.code === "42703") {
        return NextResponse.json(
          { error: "يرجى تشغيل ملف SQL (04_admin_password_hash.sql) في Supabase أولاً." },
          { status: 500 }
        );
      }
      throw fetchErr;
    }

    if (!adminRow) {
      return NextResponse.json(
        { error: "تعذر العثور على حساب المدير في قاعدة البيانات." },
        { status: 404 }
      );
    }

    const activeHash = adminRow.password_hash?.trim() || process.env.ADMIN_PASSWORD_HASH?.trim();
    if (!activeHash || !verifyScryptPassword(currentPassword, activeHash)) {
      return NextResponse.json(
        { error: "كلمة المرور الحالية غير صحيحة." },
        { status: 400 }
      );
    }

    const newHash = hashScryptPassword(newPassword);
    const { error: updateErr } = await supabase
      .from("admins")
      .update({ password_hash: newHash })
      .eq("id", adminRow.id);

    if (updateErr) throw updateErr;

    return NextResponse.json({
      success: true,
      message: "تم تحديث كلمة مرور الإدارة بنجاح ✅",
    });
  } catch (err) {
    console.error("Admin change-password error:", err);
    return NextResponse.json(
      { error: "حدث خطأ غير متوقع أثناء تغيير كلمة المرور." },
      { status: 500 }
    );
  }
}
