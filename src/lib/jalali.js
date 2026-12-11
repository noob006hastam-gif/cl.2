// تاریخ‌ها در دیتابیس میلادی (ISO: YYYY-MM-DD) ذخیره می‌شوند و فقط هنگام نمایش/ورود شمسی‌اند.
import { normalizeDigits } from './format';

const pad2 = (n) => String(n).padStart(2, '0');

// ساخت Intl.DateTimeFormat گران است؛ یک‌بار می‌سازیم و همهٔ تبدیل‌ها را در UTC انجام می‌دهیم.
const partsFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-latn', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC',
});
const weekdayFormatter = new Intl.DateTimeFormat('fa-IR', { weekday: 'long', timeZone: 'UTC' });

const isoFromUtcDate = (d) => `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
const utcNoon = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
};

// «شروع روز کاری»: پیک‌ها بعد از نیمه‌شب هم هنوز در روز کاری قبل‌اند. با مقدار ۵، ساعت ۲ بامداد «امروز» همان روز قبل حساب می‌شود.
// پیش‌فرض ۰ (نیمه‌شب) یعنی رفتار قبلی. از تنظیمات برنامه تغییر می‌کند.
let dayStartHour = 0;
export const setDayStartHour = (hour) => {
  dayStartHour = Math.min(8, Math.max(0, Math.round(Number(hour) || 0)));
};

/** امروز (میلادی، ISO) بر اساس ساعت محلی دستگاه و «شروع روز کاری» */
export const todayIso = (now = new Date()) => {
  const d = new Date(now.getTime() - dayStartHour * 3600000);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

export const addDays = (iso, days) => {
  const d = utcNoon(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return isoFromUtcDate(d);
};

export const isValidIso = (iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso || '') && !Number.isNaN(utcNoon(iso).getTime());

export function jalaliParts(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return null;
  const parts = partsFormatter.formatToParts(new Date(Date.UTC(y, m - 1, d, 12)));
  const get = (type) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get('year'), month: get('month'), day: get('day') };
}

/** نمایش شمسی: 1405/09/14 */
export function jalaliDate(iso) {
  const p = jalaliParts(iso);
  return p ? `${p.year}/${pad2(p.month)}/${pad2(p.day)}` : '—';
}

export const jalaliInputValue = (iso) => jalaliDate(iso).replace('—', '');

/** نام روز هفته: «شنبه» */
export const weekdayName = (iso) => (iso ? weekdayFormatter.format(utcNoon(iso)) : '');

/** ورودی شمسی (۱۴۰۵/۹/۱۴ یا با رقم فارسی) → ISO میلادی؛ در صورت نامعتبربودن رشتهٔ خالی. */
export function jalaliInputToIso(value) {
  const normalized = normalizeDigits(value).replace(/[.\-]/g, '/').trim();
  const match = normalized.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (!match) return '';
  const jy = Number(match[1]);
  const jm = Number(match[2]);
  const jd = Number(match[3]);
  if (jm < 1 || jm > 12 || jd < 1 || jd > (jm <= 6 ? 31 : 30)) return '';
  // اولین روز فروردینِ سال خواسته‌شده را در تقویم میلادی پیدا می‌کنیم.
  const start = new Date(Date.UTC(jy + 621, 2, 19, 12));
  let newYear = null;
  for (let offset = 0; offset < 6; offset += 1) {
    const candidate = new Date(start.getTime() + offset * 86400000);
    const p = jalaliParts(isoFromUtcDate(candidate));
    if (p?.year === jy && p.month === 1 && p.day === 1) { newYear = candidate; break; }
  }
  if (!newYear) return '';
  const dayOfYear = (jm <= 6 ? (jm - 1) * 31 : 186 + (jm - 7) * 30) + jd - 1;
  const iso = isoFromUtcDate(new Date(newYear.getTime() + dayOfYear * 86400000));
  const check = jalaliParts(iso);
  return check?.year === jy && check.month === jm && check.day === jd ? iso : '';
}

/**
 * قالب‌دهی حین تایپ: ۱۴۰۵۰۹۱۴ → 1405/09/14
 * (کیبوردِ عددی اندروید «/» ندارد؛ پس خودمان می‌گذاریم.)
 * اگر کاربر خودش جداکننده تایپ کرده و قالب درست است، همان را نگه می‌داریم.
 */
export function formatJalaliTyping(raw) {
  const text = normalizeDigits(raw).replace(/[.\-]/g, '/').replace(/[^\d/]/g, '');
  if (/^\d{0,4}(\/\d{0,2}(\/\d{0,2})?)?$/.test(text)) return text;
  const digits = text.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}/${digits.slice(4)}`;
  return `${digits.slice(0, 4)}/${digits.slice(4, 6)}/${digits.slice(6)}`;
}

/** پیش‌تنظیم‌های بازهٔ زمانی (ماه شمسی). */
export function periodPresets(today = todayIso()) {
  const p = jalaliParts(today);
  const monthStart = jalaliInputToIso(`${p.year}/${p.month}/1`);
  const nextY = p.month === 12 ? p.year + 1 : p.year;
  const nextM = p.month === 12 ? 1 : p.month + 1;
  const nextMonthStart = jalaliInputToIso(`${nextY}/${nextM}/1`);
  const prevY = p.month === 1 ? p.year - 1 : p.year;
  const prevM = p.month === 1 ? 12 : p.month - 1;
  const prevMonthStart = jalaliInputToIso(`${prevY}/${prevM}/1`);
  return [
    { id: 'today', label: 'امروز', from: today, to: today },
    { id: 'yesterday', label: 'دیروز', from: addDays(today, -1), to: addDays(today, -1) },
    { id: 'week', label: '۷ روز اخیر', from: addDays(today, -6), to: today },
    { id: 'month', label: 'این ماه', from: monthStart, to: addDays(nextMonthStart, -1) },
    { id: 'prevMonth', label: 'ماه قبل', from: prevMonthStart, to: addDays(monthStart, -1) },
    { id: 'all', label: 'همه', from: '', to: '' },
  ];
}

export const monthStartIso = () => periodPresets().find((p) => p.id === 'month').from;

/** شناسایی پیش‌تنظیم فعال؛ در غیر این صورت «custom». */
export function activePresetId(from, to, today = todayIso()) {
  const hit = periodPresets(today).find((p) => p.from === from && p.to === to);
  return hit ? hit.id : 'custom';
}

/** متن خوانا برای بازه */
export function periodLabel(from, to) {
  if (!from && !to) return 'همهٔ زمان‌ها';
  if (from && to && from === to) return jalaliDate(from);
  return `${from ? jalaliDate(from) : 'از ابتدا'} تا ${to ? jalaliDate(to) : 'امروز'}`;
}
