import { NextRequest, NextResponse } from "next/server";
import sharp, { type Metadata } from "sharp";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { verifyAdminSession } from "@/lib/adminAuth";
import { checkRateLimit, RATE_LIMITS, rateLimitExceededResponse } from "@/lib/rateLimit";

// الحد الأقصى للحجم: 5 ميجابايت
const MAX_FILE_SIZE = 5 * 1024 * 1024;
// الحد الأقصى لعدد البكسلات للحماية من هجمات Image Decompression Bomb (25 ميجابكسل)
const MAX_INPUT_PIXELS = 25_000_000;
// الصيغ الفعلية المسموح بها بعد فحص البايتات عبر sharp.metadata()
const ALLOWED_SHARP_FORMATS = new Set(["jpeg", "png", "webp"]);
// أنواع الصور المسموح بها مبدئياً
const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
// الأقسام المسموح برفع الصور إليها
const ALLOWED_TARGETS = ["product", "banner", "category"];

export async function POST(req: NextRequest) {
  try {
    // 🛡️ 1. فحص Rate Limit
    const rl = await checkRateLimit(req, RATE_LIMITS.upload);
    if (!rl.allowed) {
      return rateLimitExceededResponse(rl.retryAfterSeconds);
    }

    // 🛡️ 2. فحص أمني: التحقق من توقيع جلسة الإدارة عبر السيرفر
    const session = await verifyAdminSession(req);
    if (!session) {
      return NextResponse.json(
        { error: "غير مصرح لك برفع الصور. يرجى تسجيل الدخول إلى لوحة التحكم أولاً." },
        { status: 401 }
      );
    }

    const supabase = getSupabaseAdmin();
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    let target = (formData.get("target") as string) || "product";

    if (!file) {
      return NextResponse.json({ error: "لم يتم اختيار أي ملف" }, { status: 400 });
    }

    // 🔒 3. فحص الحجم لمنع استهلاك الذاكرة
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "حجم الصورة كبير جداً، الحد الأقصى المسموح به هو 5 ميجابايت" },
        { status: 400 }
      );
    }

    // 🔒 4. فحص أولي لنوع الملف المعلن
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: "نوع الملف غير مدعوم، يرجى رفع صور بصيغة JPG أو PNG أو WebP فقط" },
        { status: 400 }
      );
    }

    // 🔒 5. حماية مسار المجلد
    if (!ALLOWED_TARGETS.includes(target)) {
      target = "product";
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // 🔒 6. فحص البايتات الفعلية وحماية ضد Image Bomb (limitInputPixels)
    let metadata: Metadata;
    try {
      metadata = await sharp(buffer, {
        limitInputPixels: MAX_INPUT_PIXELS,
        failOn: "error",
      }).metadata();
    } catch {
      return NextResponse.json(
        { error: "ملف الصورة تالف أو أبعاده تتجاوز الحد الآمن المسموح به." },
        { status: 400 }
      );
    }

    if (!metadata.format || !ALLOWED_SHARP_FORMATS.has(metadata.format)) {
      return NextResponse.json(
        { error: "محتوى الملف الفعلي ليس صورة صالحة (JPG / PNG / WebP فقط)." },
        { status: 400 }
      );
    }

    // تحديد أبعاد وضغط الصورة بحسب الاستخدام
    let maxWidth = 800;
    let maxHeight = 800;
    let quality = 80;

    if (target === "banner") {
      maxWidth = 1200;
      maxHeight = 600;
      quality = 85;
    } else if (target === "category") {
      maxWidth = 400;
      maxHeight = 400;
      quality = 80;
    }

    // ضغط ومعالجة آمنة وسريعة بصيغة WebP مع مهلة زمنية وحد بكسلات
    const optimizedBuffer = await sharp(buffer, {
      limitInputPixels: MAX_INPUT_PIXELS,
      failOn: "error",
    })
      .timeout({ seconds: 10 })
      .rotate()
      .resize({
        width: maxWidth,
        height: maxHeight,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({
        quality,
        effort: 3,
        smartSubsample: true,
      })
      .toBuffer();

    const fileName = `${target}-${Date.now()}-${Math.random().toString(36).substring(2, 8)}.webp`;
    const filePath = `${target}/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from("store-images")
      .upload(filePath, optimizedBuffer, {
        contentType: "image/webp",
        cacheControl: "31536000, immutable",
        upsert: false,
      });

    if (uploadError) {
      console.error("Supabase storage upload error:", uploadError);
      return NextResponse.json({ error: "تعذر حفظ الصورة على الخادم السحابي." }, { status: 500 });
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from("store-images").getPublicUrl(filePath);

    return NextResponse.json({ url: publicUrl });
  } catch (err: unknown) {
    console.error("Upload & optimize error:", err);
    return NextResponse.json(
      { error: "حدث خطأ غير متوقع أثناء معالجة الصورة." },
      { status: 500 }
    );
  }
}
