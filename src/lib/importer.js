// خواندن خروجی HAR اپ دفتر (Safir) که با PCAPdroid گرفته می‌شود.
//
// ساختار نمونهٔ واقعی (فایل «tn»):
//   POST …/Safir/AllRequest   ← { Requests:[{id,from_address,to_address,total_factor,date,status,peyk_price}],
//                                 AllKeraye, PeykMoney, OfficeCommission, PayedOfficeCommission }
//                               (بدنهٔ درخواست: {"PeykID":…,"Date":"1405-09-14"})
//   POST …/Safir/GetRequest   ← [ {id,cash,total_factor,accepted_date,…}, {tel1,manager}, {description} ]  (به‌ازای هر سفارش)
//                               cash = مبلغ فاکتور مغازه (فقط فاکتور؛ کرایه جداست و در peyk_price است)
//   سفارش فاکتوردار ← «پوز دفتر» = فاکتور + کرایه خودکار پر می‌شود (کاربر در پیش‌نمایش اصلاح می‌کند)
//
// فقط «بدنهٔ پاسخ» خوانده می‌شود؛ هدرها، کوکی نشست (PHPSESSID) و شمارهٔ تلفن‌ها وارد برنامه نمی‌شوند.
import { normalizeDigits, toAmount, money } from './format';
import { jalaliInputToIso, todayIso } from './jalali';
import { COMMISSION_RATE } from './calc';

const pad2 = (n) => String(n).padStart(2, '0');
const localIso = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const localTime = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const fromDateObject = (d) => ({ date: localIso(d), time: localTime(d) });

export function parseSourceDate(value) {
  if (value === null || value === undefined || value === '') return { date: '', time: '' };

  // timestamp ثانیه‌ای/میلی‌ثانیه‌ای
  if (typeof value === 'number' || (typeof value === 'string' && /^\d{10,13}$/.test(normalizeDigits(value).trim()))) {
    const numeric = Number(normalizeDigits(value));
    const date = new Date(numeric < 1e12 ? numeric * 1000 : numeric);
    if (!Number.isNaN(date.getTime())) return fromDateObject(date);
  }

  const raw = normalizeDigits(value).trim();

  // رشته‌ای که منطقهٔ زمانی دارد (Z یا +03:30) باید به ساعت محلی تبدیل شود؛
  // وگرنه سفارش‌های آخر شب به روز اشتباه می‌افتند.
  if (/\dT\d{1,2}:\d{2}/.test(raw) && /(Z|[+-]\d{2}:?\d{2})$/i.test(raw)) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return fromDateObject(parsed);
  }

  // سال کوچک‌تر از ۱۷۰۰ یعنی شمسی (مثل «1405-09-14 22:25:04» در اپ دفتر)
  const toIso = (ys, ms, ds) => (Number(ys) > 1700
    ? `${ys}-${pad2(Number(ms))}-${pad2(Number(ds))}`
    : jalaliInputToIso(`${ys}/${Number(ms)}/${Number(ds)}`));

  const ymd = raw.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s]+(\d{1,2}:\d{2}(?::\d{2})?))?/);
  if (ymd) {
    const date = toIso(ymd[1], ymd[2], ymd[3]);
    if (date) return { date, time: ymd[4] ? ymd[4].slice(0, 5) : '' };
  }
  const dmy = raw.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})(?:[ T]+(\d{1,2}:\d{2}(?::\d{2})?))?/);
  if (dmy) {
    const date = toIso(dmy[3], dmy[2], dmy[1]);
    if (date) return { date, time: dmy[4] ? dmy[4].slice(0, 5) : '' };
  }
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime()) && /[T ]\d{1,2}:\d{2}/.test(raw)) return fromDateObject(parsed);
  return { date: '', time: '' };
}

const DATE_KEYS = ['date', 'order_date', 'orderDate', 'created_at', 'createdAt', 'request_date', 'requestDate', 'registered_at', 'registeredAt', 'timestamp', 'time'];

/** تاریخ/ساعت هر سفارش. اگر چیزی پیدا نشد: تاریخ درخواست (Date) و در نهایت امروز با پرچم guessed. */
function getOrderDate(item, fallbackDate) {
  for (const key of DATE_KEYS) {
    const result = parseSourceDate(item?.[key]);
    if (result.date) return { ...result, guessed: false };
  }
  const findNested = (value, depth = 0) => {
    if (!value || typeof value !== 'object' || depth > 3) return null;
    for (const [key, child] of Object.entries(value)) {
      if (/date|time|created|timestamp|registered/i.test(key)) {
        const result = parseSourceDate(child);
        if (result.date) return result;
      }
      if (child && typeof child === 'object') {
        const nested = findNested(child, depth + 1);
        if (nested) return nested;
      }
    }
    return null;
  };
  const nested = findNested(item);
  if (nested) return { ...nested, guessed: false };
  if (fallbackDate) return { date: fallbackDate, time: '', guessed: false };
  return { date: todayIso(), time: '', guessed: true };
}

/* ───────── استخراج بدنه‌ها ───────── */

function decodeBody(content) {
  if (!content?.text) return '';
  if (content.encoding !== 'base64') return content.text;
  try { return decodeURIComponent(escape(atob(content.text))); } catch { /* ادامه */ }
  try { return atob(content.text); } catch { return ''; }
}

const tryJson = (text) => {
  if (typeof text !== 'string' || !text.trim()) return undefined;
  try { return JSON.parse(text); } catch { return undefined; }
};

/** فهرست {body, request} از متن خام، پاسخ HTTP یا HAR */
function collectEntries(text) {
  const out = [];
  const add = (body, request = null) => { if (body !== undefined && body !== null) out.push({ body, request }); };

  // متن خام: ممکن است هدرهای HTTP قبل از JSON باشند.
  const first = text.indexOf('{');
  if (first >= 0) {
    add(tryJson(text.slice(first)));
    const last = text.lastIndexOf('}');
    if (last > first) add(tryJson(text.slice(first, last + 1)));
  }
  const whole = tryJson(text);
  add(whole);

  // HAR
  const walk = (value) => {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) { value.forEach(walk); return; }
    if (value.response?.content?.text) {
      add(tryJson(decodeBody(value.response.content)), tryJson(value.request?.postData?.text) ?? null);
    }
    Object.values(value).forEach((child) => { if (child && typeof child === 'object') walk(child); });
  };
  if (whole && typeof whole === 'object') walk(whole);
  return out;
}

/** جزئیات یک سفارش (پاسخ GetRequest): آرایه‌ای که عضو اولش id و کرایه دارد */
function asDetail(body) {
  if (!Array.isArray(body)) return null;
  const main = body.find((x) => x && typeof x === 'object' && !Array.isArray(x) && 'id' in x && ('peyk_price' in x || 'cash' in x));
  if (!main) return null;
  const description = body.find((x) => x && typeof x === 'object' && 'description' in x)?.description;
  return {
    id: String(main.id).trim(),
    cash: toAmount(main.cash),
    totalFactor: toAmount(main.total_factor),
    description: typeof description === 'string' ? description.trim() : '',
  };
}

function summarize(requests, payload, request, rate) {
  const ids = new Set();
  let rowsFare = 0;
  for (const item of requests) {
    const id = String(item?.id ?? item?.order_id ?? item?.orderId ?? '').trim();
    if (!id || ids.has(id)) continue;
    ids.add(id);
    rowsFare += toAmount(item.peyk_price ?? item.peykPrice);
  }
  const reported = (key) => (payload[key] === undefined || payload[key] === null ? null : toAmount(payload[key]));
  const allKeraye = reported('AllKeraye');
  if (allKeraye === null) return null; // پاسخ، خلاصهٔ مالی دفتر را ندارد
  const peykMoney = reported('PeykMoney');
  const officeCommission = reported('OfficeCommission');
  return {
    date: parseSourceDate(request?.Date).date,
    rowCount: ids.size,
    rowsFare,
    allKeraye,
    peykMoney,
    officeCommission,
    payedOfficeCommission: reported('PayedOfficeCommission'),
    // سه کنترل: جمع کرایهٔ ردیف‌ها، کمیسیون ۲۰٪، و کارکرد (کرایه − کمیسیون)
    fareMatches: rowsFare === allKeraye,
    commissionMatches: officeCommission === null || Math.round(allKeraye * rate) === officeCommission,
    netMatches: peykMoney === null || officeCommission === null || allKeraye - officeCommission === peykMoney,
  };
}

/**
 * خروجی: { rows, summaries, detailCount }
 *  rows       ← سفارش‌های بدون تکرار (بر اساس شماره سفارش)، با جزئیات GetRequest ادغام‌شده
 *  summaries  ← جمع‌های اعلامی دفتر (AllKeraye …) برای هر روز، همراه نتیجهٔ مقایسه با ردیف‌ها
 */
export function parseCapture(raw, { commissionRate = COMMISSION_RATE } = {}) {
  const text = String(raw || '').trim();
  if (!text) throw new Error('متن یا فایل لاگ خالی است.');

  const entries = collectEntries(text);
  const byId = new Map();   // آخرین پاسخ برای هر سفارش برنده است
  const details = new Map();
  const summaryByDate = new Map();

  for (const { body, request } of entries) {
    const detail = asDetail(body);
    if (detail) { details.set(detail.id, detail); continue; }

    const requests = Array.isArray(body?.Requests) ? body.Requests : Array.isArray(body?.requests) ? body.requests : null;
    if (!requests) continue;
    const requestDate = parseSourceDate(request?.Date).date;
    for (const item of requests) {
      const id = String(item?.id ?? item?.order_id ?? item?.orderId ?? '').trim();
      if (id) byId.set(id, { item, requestDate });
    }
    const summary = summarize(requests, body, request, commissionRate);
    if (summary) summaryByDate.set(summary.date || `?${summaryByDate.size}`, summary);
  }

  if (!byId.size) {
    throw new Error('هیچ فهرست سفارشی پیدا نشد. باید پاسخ JSON شامل Requests (AllRequest) یا فایل HAR دارای پاسخ API باشد.');
  }

  const rows = [];
  for (const [id, { item, requestDate }] of byId) {
    const source = getOrderDate(item, requestDate);
    const detail = details.get(id);
    const fare = toAmount(item.peyk_price ?? item.peykPrice);
    const factor = toAmount(item.total_factor) || detail?.totalFactor || 0;
    // «cash» در جزئیات دفتر = مبلغ فاکتور مغازه (تأیید کاربر)، و کرایه جداست (peyk_price).
    // پس cash عیناً «فاکتور مغازه» می‌شود و از آن چیزی کم نمی‌شود. «نقدیِ دریافتی مستقیم» (کرایه) را
    // دفتر نمی‌گوید؛ کاربر خودش در پیش‌نمایش پر می‌کند.
    const officeCash = detail?.cash || 0;
    const invoice = officeCash || factor;
    // سفارش فاکتوردار معمولاً با پوز دفتر کشیده می‌شود؛ پس پوز = فاکتور + کرایه (در پیش‌نمایش قابل اصلاح است).
    const pos = invoice ? invoice + fare : 0;
    const noteParts = [
      `مبدأ: ${item.from_address || '—'}`,
      `مقصد: ${item.to_address || '—'}`,
      `کد وضعیت منبع: ${item.status ?? '—'}`,
    ];
    if (officeCash) noteParts.push(`فاکتور مغازه (نقد ثبت‌شده در دفتر): ${money(officeCash)}`);
    if (detail?.description) noteParts.push(`توضیح: ${detail.description}`);

    rows.push({
      order_number: id,
      order_date: source.date,
      order_time: source.time,
      date_guessed: source.guessed,
      fare: String(fare || ''),
      invoice_amount: invoice ? String(invoice) : '',
      cash_received: '', card_transfer: '', office_pos: pos ? String(pos) : '', personal_purchase: '',
      status: 'settled',
      notes: noteParts.join(' | '),
      source_status: item.status === undefined || item.status === null ? '' : String(item.status),
      office_cash: officeCash,       // برای نمایش در پیش‌نمایش؛ ذخیره نمی‌شود
      invoice_from_office: officeCash > 0,
      pos_autofilled: pos > 0,
      has_detail: Boolean(detail),
    });
  }

  return { rows, summaries: [...summaryByDate.values()], detailCount: details.size };
}

/** سازگاری با نسخه‌های قبل */
export const parseCapturedOrders = (raw) => parseCapture(raw).rows;
