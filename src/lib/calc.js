// ─────────────────────────────────────────────────────────────
//  منطق اصلی محاسبات — این فایل همان فرمول‌های نسخهٔ ۴.۳.۱ است.
//  فقط از Dashboard جدا شده تا قابل‌آزمون باشد. فرمول‌ها را تغییر نده:
//    • سفارش لغوشده در هیچ جمعی نمی‌آید
//    • کمیسیون = ۲۰٪ جمع کرایه (از تسویه کرایه کم نمی‌شود). نرخ از تنظیمات قابل تغییر است؛ پیش‌فرض همان ۲۰٪
//    • کسری/اضافه‌دریافت = کرایه − (نقد + کارت‌به‌کارت) − واریزی دفتر
//    • تسویه‌ای که با بازه هم‌پوشانی دارد، کامل حساب می‌شود
//  افزوده‌شده در ۴.۵: «طلب از دفتر» = تطبیق کرایه + خرید از جیب پیک (۱۰۰٪ بازپرداخت، خارج از پایهٔ کمیسیون).
//  افزوده‌شده در ۴.۷: نقدی که به دفتر تحویل داده‌ای هم به طلب اضافه می‌شود (بخشی از کرایه‌ات بوده و فقط اسکناس نگه نداشته‌ای)،
//  و اختلاف‌های ریز (کارمزد پوز) تا یک «حد تحمل» تنظیم‌پذیر، تراز حساب می‌شوند.
//  فیلد قدیمی `difference` (فقط کرایه) همان‌طور که بود می‌ماند.
// ─────────────────────────────────────────────────────────────

export const COMMISSION_RATE = 0.2;

/** مقدار عددی غیرمنفی (null/NaN → ۰) */
export const number = (value) => Math.max(0, Number(value) || 0);

export const inRange = (date, from, to) => (!from || date >= from) && (!to || date <= to);

export function ordersInPeriod(orders, from, to) {
  return orders.filter((o) => inRange(o.order_date, from, to));
}

export function expensesInPeriod(expenses, from, to) {
  return expenses.filter((e) => inRange(e.expense_date, from, to));
}

/** جمع‌های بازه (فقط سفارش‌های غیرلغو) */
export function computeStats(periodOrders, rate = COMMISSION_RATE) {
  const active = periodOrders.filter((o) => o.status !== 'cancelled');
  const sum = (key) => active.reduce((total, o) => total + number(o[key]), 0);
  const fare = sum('fare');
  const cash = sum('cash_received');
  const card = sum('card_transfer');
  const commission = fare * rate;
  return {
    count: active.length,
    invoices: sum('invoice_amount'),
    fare,
    commission,
    direct: cash + card,
    pos: sum('office_pos'),
    personalPurchase: sum('personal_purchase'),
    // موارد اطلاعاتی (در فرمول‌های اصلی نقشی ندارند)
    cash,
    card,
    net: fare - commission, // «کارکرد» در اپ دفتر
  };
}

/** تسویه‌هایی که بازهٔ آن‌ها با بازهٔ انتخابی هم‌پوشانی دارد */
export function settlementsInPeriod(settlements, from, to) {
  return settlements.filter((s) => (!from || s.period_end >= from) && (!to || s.period_start <= to));
}

/** تسویه‌هایی که فقط بخشی از آن‌ها داخل بازه است (کامل حساب می‌شوند؛ باید به کاربر هشدار داد) */
export function partialSettlements(periodSettlements, from, to) {
  return periodSettlements.filter(
    (s) => (from && s.period_start < from) || (to && s.period_end > to),
  );
}

/** تطبیق کرایه با دفتر */
export function computeReconciliation(stats, periodSettlements) {
  const officePaid = periodSettlements.reduce((sum, s) => sum + number(s.office_transfer_received), 0);
  const commissionPaid = periodSettlements.reduce((sum, s) => sum + number(s.commission_paid), 0);
  const cashHandedOver = periodSettlements.reduce((sum, s) => sum + number(s.cash_handed_over), 0);
  // فقط تطبیق کرایه: کل کرایه = دریافتی مستقیم (نقد/کارت) + واریزی دفتر.
  // فاکتور فروشگاه، خرید شخصی، پوز و کمیسیون حساب‌های جدا هستند.
  const difference = stats.fare - stats.direct - officePaid;
  // خرید از جیب پیک را دفتر باید کامل برگرداند (مشتری آن را از طریق پوز/دفتر پرداخته)؛
  // پس هر چه دفتر واریز کرده، باید کرایهٔ باقی‌مانده + خرید را بپوشاند.
  // نقدی که به دفتر داده‌ای، پیش‌تر در «دریافتی مستقیم» حساب شده بود ولی دیگر دست تو نیست؛ پس دفتر باید برگرداند.
  const claim = difference + stats.personalPurchase + cashHandedOver;
  return {
    officePaid,
    commissionPaid,
    cashHandedOver,
    difference,   // فقط کرایه (منطق نسخه‌های ۴.۱ تا ۴.۴)
    claim,        // کرایه + خرید شخصی + نقد تحویلی به دفتر  (>۰ یعنی دفتر هنوز بدهکار است)
    // اطلاعاتی: کمیسیونی که هنوز در اپ دفتر نپرداخته‌ای
    commissionRemaining: stats.commission - commissionPaid,
  };
}

/**
 * وضعیت تراز بر اساس اختلاف (گرد به تومان).
 * tolerance: اختلاف‌های کوچک‌تر یا مساوی این مقدار (مثلاً کارمزد پوز) «تراز» حساب می‌شوند؛ residual همان اختلاف ریز است.
 */
export function reconciliationState(difference, tolerance = 0) {
  const d = Math.round(difference);
  if (Math.abs(d) <= tolerance) return { kind: 'balanced', amount: 0, residual: d };
  return d > 0 ? { kind: 'short', amount: d, residual: 0 } : { kind: 'over', amount: -d, residual: 0 };
}

/** ریز روزانه برای مقایسه با کارت‌های روزانهٔ اپ دفتر */
export function dailyBreakdown(periodOrders, rate = COMMISSION_RATE) {
  const days = new Map();
  for (const order of periodOrders) {
    const key = order.order_date;
    if (!days.has(key)) days.set(key, { date: key, orders: [] });
    days.get(key).orders.push(order);
  }
  return [...days.values()]
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .map(({ date, orders }) => ({
      date,
      total: orders.length,
      cancelled: orders.filter((o) => o.status === 'cancelled').length,
      ...computeStats(orders, rate),
    }));
}
