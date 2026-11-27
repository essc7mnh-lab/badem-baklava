/**
 * تعقيم قيم خلايا تقارير Excel/HTML لمنع ثغرات:
 * 1. Excel Formula / CSV Injection (تحييد القيم التي تبدأ بـ = أو + أو - أو @ أو \t أو \r)
 * 2. HTML Injection / XSS عند توليد قوالب جداول HTML بصيغة .xls
 */
export function sanitizeExcelCell(value: unknown): string {
  let str = value === null || value === undefined ? "" : String(value);

  // تحييد بادئات الصيغ الخطرة في Excel
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  // هروب رموز HTML
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
