// توابع کمکی برای ورودی/نمایش اعداد و پیام‌های خطا.

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** رقم‌های فارسی و عربی را به انگلیسی تبدیل می‌کند. */
export const normalizeDigits = (value) =>
  String(value ?? '')
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));

/** نمایش مبلغ با جداکنندهٔ هزارگان (رقم انگلیسی، گرد‌شده). */
export const money = (value) =>
  new Intl.NumberFormat('en-US').format(Math.round(Number(value) || 0));

/**
 * تبدیل ورودی کاربر به مبلغ.
 * اصلاح باگ قدیمی: «45,000» یا «۴۵٬۰۰۰» قبلاً NaN و در نتیجه ۰ ذخیره می‌شد.
 */
export function toAmount(value) {
  const cleaned = normalizeDigits(value)
    .replace(/[,٬،\s\u200c\u200e\u200f]/g, '')
    .replace(/٫/g, '.');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** ارقام انگلیسی → فارسی (فقط برای برچسب‌های متنی مثل «۲۰٪») */
export const faDigits = (value) => String(value).replace(/\d/g, (d) => FA_DIGITS[Number(d)]).replace('.', '٫');

/** نرخ کمیسیون (درصد) به شکل «۲۰٪» یا «۱۷٫۵٪» */
export const pctLabel = (percent) => `${faDigits(Number(percent) || 0)}٪`;

/** فقط رقم‌ها را نگه می‌دارد (برای فیلدهای مبلغ). */
export const digitsOnly = (value) => normalizeDigits(value).replace(/\D/g, '');

/** «1234567» → «1,234,567» */
export const groupDigits = (digits) =>
  digits ? digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '';

/** قالب‌دهی حین تایپ ساعت ۲۴ساعته: 2225 → 22:25 */
export function formatTimeTyping(raw) {
  const text = normalizeDigits(raw).replace(/[^\d:]/g, '');
  if (/^\d{0,2}(:\d{0,2})?$/.test(text)) return text;
  const digits = text.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  if (digits.length === 3) return Number(digits.slice(0, 2)) < 24 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : `${digits[0]}:${digits.slice(1)}`;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

/** «9:5» یا «09:05» → «09:05»؛ نامعتبر → '' */
export function parseTime(text) {
  const m = normalizeDigits(text).trim().match(/^(\d{1,2}):(\d{1,2})$/);
  if (!m) return '';
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}` : '';
}

/** ساعت فعلی به شکل HH:MM */
export const nowTime = () => new Date().toTimeString().slice(0, 5);

export const STATUS_LABELS = {
  pending: 'در انتظار تسویه',
  settled: 'تسویه‌شده',
  cancelled: 'لغوشده',
};

export const EXPENSE_CATEGORIES = {
  fuel: 'بنزین',
  oil: 'روغن',
  repair: 'تعمیرات',
  parts: 'قطعات',
  other: 'سایر',
};

const ERROR_MAP = [
  [/failed to fetch|networkerror|load failed|network request failed|fetch failed/i,
    'اتصال اینترنت برقرار نیست. اطلاعات فرم حفظ شد؛ بعد از وصل‌شدن دوباره امتحان کن.'],
  [/invalid login credentials/i, 'ایمیل یا رمز عبور درست نیست.'],
  [/email not confirmed/i, 'ایمیلت هنوز تأیید نشده؛ لینک تأیید را در ایمیل بزن.'],
  [/user already registered/i, 'با این ایمیل قبلاً حساب ساخته شده؛ وارد شو.'],
  [/password should be at least/i, 'رمز عبور باید حداقل ۶ کاراکتر باشد.'],
  [/rate limit|too many requests|over_email_send_rate_limit/i,
    'تعداد درخواست‌ها زیاد بود؛ چند دقیقه بعد دوباره امتحان کن.'],
  [/jwt expired|invalid jwt|refresh token/i, 'نشست ورود منقضی شده؛ دوباره وارد شو.'],
  [/relation .* does not exist|could not find the table|schema cache/i,
    'جدول مورد نیاز در Supabase ساخته نشده. فایل‌های پوشهٔ supabase را اجرا کن.'],
  [/violates row-level security|permission denied/i,
    'دسترسی دیتابیس رد شد. سیاست‌های RLS (migration_user_isolation.sql) را بررسی کن.'],
  [/invalid input syntax for type (date|time)/i, 'تاریخ یا ساعت واردشده معتبر نیست.'],
  [/new password should be different/i, 'رمز جدید باید با رمز قبلی فرق داشته باشد.'],
];

/** پیام خطای قابل‌فهم فارسی؛ در صورت ناشناخته‌بودن، متن اصلی حفظ می‌شود. */
export function friendlyError(err, fallback = 'خطایی رخ داد.') {
  const raw = (err && (err.message || err.error_description || err.msg)) || '';
  if (!raw) return fallback;
  for (const [pattern, text] of ERROR_MAP) if (pattern.test(raw)) return text;
  return `${fallback} (${raw})`;
}
