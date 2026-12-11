// مدل تنظیمات (بدون React و Supabase): مقادیر پیش‌فرض، اعتبارسنجی و ذخیرهٔ محلی. قابل‌آزمون با Node.
export const SETTINGS_KEY = 'cl-settings';

export const DEFAULTS = {
  // ظاهر
  theme: 'auto',            // auto | dark | light
  accent: 'teal',           // teal | blue | amber | violet
  textSize: 'normal',       // small | normal | large
  haptics: true,
  fabCollapse: true,
  // محاسبات
  commissionRate: 20,       // درصد
  dayStartHour: 0,          // ۰ تا ۸
  balanceTolerance: 3000,   // تومان؛ اختلاف ریز (کارمزد پوز) تا این مقدار «تراز» حساب می‌شود
  // پیش‌فرض‌ها
  startTab: 'overview',     // overview | orders
  defaultPeriod: 'today',   // today | yesterday | week | month | all
  newOrderStatus: 'settled',// settled | pending
  newOrderDirect: 'cash',   // cash | card
  // فرم سفارش
  showPos: true,
  showPurchase: true,
  // فهرست‌ها
  limitSettlements: 3,
  limitDays: 7,
  limitExpenses: 10,
  updatedAt: 0,
};

const ENUMS = {
  theme: ['auto', 'dark', 'light'],
  accent: ['teal', 'blue', 'amber', 'violet'],
  textSize: ['small', 'normal', 'large'],
  startTab: ['overview', 'orders'],
  defaultPeriod: ['today', 'yesterday', 'week', 'month', 'all'],
  newOrderStatus: ['settled', 'pending'],
  newOrderDirect: ['cash', 'card'],
};
const BOOLS = ['haptics', 'fabCollapse', 'showPos', 'showPurchase'];
const CHOICES = { limitSettlements: [3, 5, 10], limitDays: [7, 14, 31], limitExpenses: [10, 20, 50], balanceTolerance: [0, 1000, 2000, 3000, 5000, 10000] };

export const TEXT_SCALE = { small: 0.92, normal: 1, large: 1.12 };

/** هر مقدار نامعتبر یا ناشناخته به پیش‌فرض برمی‌گردد (برای دادهٔ خراب localStorage یا حساب) */
export function sanitize(raw) {
  const s = { ...DEFAULTS };
  if (!raw || typeof raw !== 'object') return s;
  for (const [key, values] of Object.entries(ENUMS)) if (values.includes(raw[key])) s[key] = raw[key];
  for (const key of BOOLS) if (typeof raw[key] === 'boolean') s[key] = raw[key];
  for (const [key, values] of Object.entries(CHOICES)) if (values.includes(Number(raw[key]))) s[key] = Number(raw[key]);
  const rate = Number(raw.commissionRate);
  if (Number.isFinite(rate) && rate >= 0 && rate <= 100) s.commissionRate = Math.round(rate * 100) / 100;
  const hour = Number(raw.dayStartHour);
  if (Number.isFinite(hour) && hour >= 0 && hour <= 8) s.dayStartHour = Math.round(hour);
  const stamp = Number(raw.updatedAt);
  s.updatedAt = Number.isFinite(stamp) && stamp > 0 ? stamp : 0;
  return s;
}

export function loadLocal() {
  try {
    const stored = localStorage.getItem(SETTINGS_KEY);
    if (stored) return sanitize(JSON.parse(stored));
    const legacyTheme = localStorage.getItem('cl-theme'); // نسخه‌های قبل فقط تم را ذخیره می‌کردند
    if (legacyTheme === 'dark' || legacyTheme === 'light') return sanitize({ theme: legacyTheme });
  } catch { /* دادهٔ خراب یا حالت خصوصی */ }
  return { ...DEFAULTS };
}

export function saveLocal(settings) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* حالت خصوصی */ }
}

