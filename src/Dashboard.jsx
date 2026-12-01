import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';

const money = (value) => new Intl.NumberFormat('en-US').format(Math.round(Number(value) || 0));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const normalizeDigits = (value) => String(value ?? '').replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
const printPage = () => window.print();
const jalaliDate = (iso) => {
  if (!iso) return '—';
  const date = new Date(`${iso}T12:00:00`);
  const parts = new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-latn', { year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value || '';
  return `${get('year')}/${get('month')}/${get('day')}`;
};
// Storage remains ISO/Gregorian for database compatibility; every user-facing date is Jalali.
const jalaliParts = (iso) => {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return null;
  const parts = new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-latn', { year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(Date.UTC(y, m - 1, d, 12)));
  const get = (type) => Number(parts.find((part) => part.type === type)?.value);
  return { year: get('year'), month: get('month'), day: get('day') };
};
const jalaliInputValue = (iso) => {
  const p = jalaliParts(iso);
  return p ? `${p.year}/${String(p.month).padStart(2, '0')}/${String(p.day).padStart(2, '0')}` : '';
};
const jalaliInputToIso = (value) => {
  const normalized = normalizeDigits(value).replace(/[.\-]/g, '/').trim();
  const match = normalized.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (!match) return '';
  const [, ys, ms, ds] = match;
  const jy = Number(ys), jm = Number(ms), jd = Number(ds);
  if (jm < 1 || jm > 12 || jd < 1 || jd > (jm <= 6 ? 31 : jm <= 11 ? 30 : 30)) return '';
  // Find the Gregorian date corresponding to Farvardin 1 of the requested Jalali year.
  const start = new Date(Date.UTC(jy + 621, 2, 19, 12));
  let newYear = null;
  for (let offset = 0; offset < 6; offset += 1) {
    const candidate = new Date(start.getTime() + offset * 86400000);
    const parts = jalaliParts(`${candidate.getUTCFullYear()}-${String(candidate.getUTCMonth()+1).padStart(2,'0')}-${String(candidate.getUTCDate()).padStart(2,'0')}`);
    if (parts?.year === jy && parts.month === 1 && parts.day === 1) { newYear = candidate; break; }
  }
  if (!newYear) return '';
  const dayOfYear = (jm <= 6 ? (jm - 1) * 31 : 186 + (jm - 7) * 30) + jd - 1;
  const result = new Date(newYear.getTime() + dayOfYear * 86400000);
  const iso = `${result.getUTCFullYear()}-${String(result.getUTCMonth()+1).padStart(2,'0')}-${String(result.getUTCDate()).padStart(2,'0')}`;
  const check = jalaliParts(iso);
  return check?.year === jy && check.month === jm && check.day === jd ? iso : '';
};
const monthStart = () => { const p = jalaliParts(today()); return p ? jalaliInputToIso(`${p.year}/${p.month}/01`) : `${today().slice(0, 7)}-01`; };
const number = (value) => Math.max(0, Number(value) || 0);

const emptyOrder = () => ({
  order_number: '', order_date: today(), order_time: new Date().toTimeString().slice(0, 5),
  fare: '', invoice_amount: '', direct_received: '', direct_type: 'cash', office_pos: '',
  personal_purchase: '', personal_purchase_in_pos: false, status: 'settled', notes: ''
});
const expenseCategories = { fuel: 'بنزین', oil: 'روغن', repair: 'تعمیرات', parts: 'قطعات', other: 'سایر' };
const emptyExpense = () => ({ expense_date: today(), category: 'fuel', amount: '', description: '' });
const emptySettlement = () => ({ period_start: monthStart(), period_end: today(), office_transfer_received: '', cash_handed_over: '', commission_paid: '', notes: '' });

function csvDownload(filename, rows) {
  const csv = '\uFEFF' + rows.map((row) => row.map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = filename; link.click();
  URL.revokeObjectURL(url);
}

function Icon({ name, size = 18 }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  const paths = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
    orders: <><path d="M8 4h8l3 3v13H5V4h3Z"/><path d="M8 10h8M8 14h8M8 18h5"/><path d="M15 4v4h4"/></>,
    motorcycle: <><circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="m6 17 4-7h4l4 7M10 10l-2-3H5M14 10l2-3h3M10 10l-1 7"/></>,
    accounts: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4M16 15h1"/></>,
    plus: <><path d="M12 5v14M5 12h14"/></>,
    refresh: <><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 9a7 7 0 0 1 11.7-2L20 12M4 12l2.8 5a7 7 0 0 0 11.7-2"/></>,
    close: <><path d="m6 6 12 12M18 6 6 18"/></>,
    download: <><path d="M12 3v12m-5-5 5 5 5-5"/><path d="M5 17v4h14v-4"/></>,
    edit: <><path d="m4 16-.8 4.8L8 20l11-11-4-4L4 16Z"/><path d="m13.5 6.5 4 4"/></>,
    trash: <><path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3"/></>
  };
  return <svg {...common}>{paths[name] || paths.overview}</svg>;
}

function JalaliDateInput({ value, onChange, required = false, label }) {
  const [draft, setDraft] = useState(jalaliInputValue(value));
  useEffect(() => { setDraft(jalaliInputValue(value)); }, [value]);
  return <input type="text" inputMode="numeric" dir="ltr" className="jalali-date-input" aria-label={label || 'تاریخ شمسی'} placeholder="۱۴۰۵/۰۹/۱۰" value={draft} required={required} onChange={(event) => {
    const next = normalizeDigits(event.target.value).replace(/[^0-9/.-]/g, '');
    setDraft(next);
    const iso = jalaliInputToIso(next);
    if (iso) onChange(iso);
    else if (!next) onChange('');
  }} onBlur={() => { if (value) setDraft(jalaliInputValue(value)); else setDraft(''); }} />;
}

export default function Dashboard({ user, onSignOut }) {
  const [tab, setTab] = useState('overview');
  const [language, setLanguage] = useState(() => localStorage.getItem('courier-ledger-language') || 'fa');
  const [orders, setOrders] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState(monthStart());
  const [toDate, setToDate] = useState(today());
  const [orderForm, setOrderForm] = useState(emptyOrder());
  const [editingOrder, setEditingOrder] = useState(null);
  const [showOrderForm, setShowOrderForm] = useState(false);
  const [expenseForm, setExpenseForm] = useState(emptyExpense());
  const [editingExpense, setEditingExpense] = useState(null);
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [settlementForm, setSettlementForm] = useState(emptySettlement());
  const [showSettlementForm, setShowSettlementForm] = useState(false);
  const [touchStartY, setTouchStartY] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [orderResult, expenseResult, settlementResult] = await Promise.all([
        supabase.from('orders').select('*').eq('user_id', user.id).order('order_date', { ascending: false }).order('order_time', { ascending: false }).limit(2000),
        supabase.from('motorcycle_expenses').select('*').eq('user_id', user.id).order('expense_date', { ascending: false }).limit(2000),
        supabase.from('settlements').select('*').eq('user_id', user.id).order('period_end', { ascending: false }).limit(500)
      ]);
      if (orderResult.error) throw orderResult.error;
      if (expenseResult.error) throw expenseResult.error;
      if (settlementResult.error) throw settlementResult.error;
      setOrders(orderResult.data || []); setExpenses(expenseResult.data || []); setSettlements(settlementResult.data || []);
    } catch (err) { setError(err.message || 'بارگذاری اطلاعات ناموفق بود. اتصال و دسترسی دیتابیس را بررسی کن.'); }
    finally { setLoading(false); }
  }, [user.id]);
  useEffect(() => { loadData(); }, [loadData]);
  useEffect(() => {
    localStorage.setItem('courier-ledger-language', language);
    const translations = {
      'دفتر حساب پیک موتوری':'Motorcycle Courier Ledger','خروج':'Sign out','داشبورد':'Dashboard','سفارش‌ها':'Orders','موتور':'Motorcycle','حساب‌وکتاب':'Accounts',
      'اطلاعات مالی و کاری خودت رو مدیریت کن.':'Manage your work and financial records.','تازه‌سازی اطلاعات':'Refresh data','در حال دریافت اطلاعات...':'Loading data...',
      'از تاریخ':'From date','تا تاریخ':'To date','تعداد سفارش':'Order count','مجموع فاکتور مغازه':'Store invoices total','مجموع فاکتور فروشگاه‌ها':'Store invoices total','مجموع کرایه':'Total fares','کمیسیون ۲۰٪':'20% commission','دریافتی مستقیم':'Direct collections','واریزی دفتر به پیک':'Office transfers to courier','اختلاف تسویه کرایه':'Fare settlement difference','کسری / اضافه‌دریافت کرایه':'Fare shortfall / overpayment','مجموع خرید شخصی مشتری':'Customer personal purchases','پوز دفتر':'Office POS','مورد':'items','تومان':'Toman','مجموع فاکتور فروشگاه‌ها':'Store invoices total','مجموع پوز دفتر':'Office POS total','کمیسیون ۲۰٪ (مستقل)':'20% commission (separate)','دریافتی نقدی و کارت‌به‌کارت':'Cash and card collections','خرید شخصی مشتری':'Customer personal purchases','اختلاف تسویه کرایه':'Fare settlement difference','کسری / اضافه‌دریافت کرایه':'Fare shortfall / overpayment','واریزی دفتر به تو':'Office transfers to you','پول نقد تحویل‌داده‌شده به دفتر':'Cash handed to office','ثبت تسویه با دفتر':'Record office settlement','تسویه‌ها و گزارش مالی':'Settlements and financial report','سوابق تسویه با دفتر و جمع‌بندی عملکردت':'Office settlement history and performance summary','تفکیک هزینه‌های موتور':'Motorcycle expense breakdown','گزارش بازه انتخاب‌شده':'Selected period report','هنوز تسویه‌ای ثبت نشده.':'No settlements recorded yet.','مبنای تطبیق کرایه: مجموع کرایه باید برابر مجموع واریزی دفتر به پیک و دریافتی نقدی و کارت‌به‌کارت باشد. اختلاف این دو طرف به‌صورت مستقل نمایش داده می‌شود. فاکتور فروشگاه‌ها، خرید شخصی مشتری و پوز دفتر حساب‌های جداگانه‌اند و وارد تطبیق کرایه نمی‌شوند. کمیسیون ۲۰٪ نیز مستقل است و از تسویه کرایه کم نمی‌شود. هزینه‌های موتور جداگانه هستند.':'Fare reconciliation: total fares should equal office transfers plus cash and card collections. Any difference is shown separately. Store invoices, customer purchases and office POS are separate accounts and are excluded from fare reconciliation. The 20% commission is separate and is not deducted from fare settlement. Motorcycle expenses are tracked separately.',
      'مبالغ بر اساس تومان هستند. هزینه‌های موتور در محاسبات درآمد و حساب دفتر وارد نمی‌شوند.':'Amounts are in toman. Motorcycle expenses are tracked separately.',
      'آخرین سفارش‌ها':'Latest orders','سفارش جدید':'New order','جست‌وجوی شماره سفارش یا یادداشت...':'Search order number or notes...','بستن فرم':'Close form','ثبت سفارش':'Add order','ویرایش سفارش':'Edit order','شماره سفارش':'Order number','تاریخ':'Date','ساعت':'Time','کرایه پیک':'Courier fare','مبلغ فاکتور مغازه':'Store invoice amount','مبلغ دریافتی مستقیم':'Direct amount received','نوع دریافت مستقیم':'Direct collection type','نقدی':'Cash','کارت‌به‌کارت':'Card transfer','کل مبلغ پوز دفتر (فاکتور، کرایه و در صورت وجود خرید شخصی)':'Total office POS amount (invoice, fare and personal purchase if applicable)','مبلغ خرید مشتری که پیک از جیب پرداخت کرده':'Customer purchase paid out of pocket by courier','وضعیت':'Status','در انتظار تسویه':'Pending','تسویه‌شده':'Settled','لغوشده':'Cancelled','یادداشت':'Notes','ذخیره سفارش':'Save order','لغو و بستن':'Cancel and close','فهرست سفارش‌ها':'Orders list','عملیات':'Actions','شماره':'Number','فاکتور':'Invoice','ویرایش':'Edit','حذف':'Delete','سفارشی در این بازه پیدا نشد.':'No orders found for this period.',
      'هزینه موتور در بازه':'Motorcycle expenses in period','ثبت هزینه موتور':'Add motorcycle expense','ویرایش هزینه':'Edit expense','هزینه جدید':'New expense','دسته‌بندی':'Category','مبلغ':'Amount','شرح هزینه':'Expense description','مثلاً روغن موتور':'e.g. engine oil','ذخیره هزینه':'Save expense','سوابق هزینه موتور':'Motorcycle expense history','هنوز هزینه‌ای ثبت نشده.':'No expenses recorded yet.',
      'تسویه‌ها و گزارش مالی':'Settlements and financial report','سوابق تسویه با دفتر و جمع‌بندی عملکردت':'Office settlement history and performance summary','ثبت تسویه با دفتر':'Record office settlement','ثبت تسویه':'Record settlement','شروع دوره':'Period start','پایان دوره':'Period end','واریزی دفتر به تو':'Office transfer to you','پول نقد تحویل‌داده‌شده به دفتر':'Cash handed to office','کمیسیون پرداخت‌شده':'Commission paid','تاریخچه تسویه‌ها':'Settlement history','شروع':'Start','پایان':'End','واریزی دفتر':'Office transfer','نقد تحویلی':'Cash handed over','کمیسیون پرداختی':'Commission paid','گزارش بازه انتخاب‌شده':'Selected period report','دانلود CSV / اکسل':'Download CSV / Excel','چاپ / ذخیره PDF':'Print / Save PDF',
      'مبنای تطبیق کرایه: مجموع کرایه باید برابر مجموع واریزی دفتر به پیک و دریافتی نقدی و کارت‌به‌کارت باشد. اختلاف این دو طرف به‌صورت مستقل نمایش داده می‌شود. فاکتور فروشگاه‌ها، خرید شخصی مشتری و پوز دفتر حساب‌های جداگانه‌اند و وارد تطبیق کرایه نمی‌شوند. کمیسیون ۲۰٪ نیز مستقل است و از تسویه کرایه کم نمی‌شود. هزینه‌های موتور جداگانه هستند.':'Fare reconciliation: total fares should equal office transfers plus cash and card collections. Store invoices, customer purchases and office POS are tracked separately. The 20% commission is calculated and paid separately, not deducted from fare settlement. Motorcycle expenses are separate.',
      'خرید را از جیب خودم پرداخت کرده‌ام (به طلبم اضافه شود)':'I paid for the customer purchase out of pocket (track separately)','خرید مشتری را از جیب خودم پرداخت کرده‌ام (مستقل ثبت شود)':'I paid for the customer purchase out of pocket (track separately)','در حال ذخیره...':'Saving...','ذخیره هزینه':'Save expense','سوابق هزینه موتور':'Motorcycle expense history','خروجی سفارش‌ها':'Export orders','خروجی هزینه‌ها':'Export expenses','بنزین':'Fuel','روغن':'Oil','تعمیرات':'Repairs','قطعات':'Parts','سایر':'Other','در انتظار':'Pending','کمیسیون پرداخت‌شده':'Commission paid','مجموع کرایه باید برابر مجموع واریزی دفتر به پیک و دریافتی نقدی و کارت‌به‌کارت باشد.':'Total fares should equal office transfers plus cash and card collections.','تاریخ شمسی':'Jalali date','تاریخ سفارش شمسی':'Jalali order date','تاریخ هزینه شمسی':'Jalali expense date','شروع دوره شمسی':'Jalali period start','پایان دوره شمسی':'Jalali period end','بخش‌های برنامه':'App sections','جست‌وجوی سفارش':'Search orders','بستن فرم':'Close form','حساب نداری؟ ثبت‌نام کن':'No account? Sign up','حساب داری؟ وارد شو':'Already have an account? Sign in','Courier Ledger · نسخه ۴ آزمایشی · اطلاعات حساب شخصی تو':'Courier Ledger · Version 4 Test · Your personal account data','هنوز هزینه‌ای ثبت نشده.':'No expenses recorded yet.','این هزینه حذف شود؟':'Delete this expense?','سفارش':'Order','ساعت':'Time','تاریخچه تسویه‌ها':'Settlement history','نقد تحویلی':'Cash handed over','یادداشت':'Notes','مبلغ':'Amount','دسته':'Category','شرح':'Description','تاریخ':'Date','شماره':'Number','وضعیت':'Status','فاکتور':'Invoice','کرایه':'Fare','عملیات':'Actions','تسویه':'Settlement','هزینه موتور':'Motorcycle expense','تازه‌سازی اطلاعات':'Refresh data','کمیسیون پرداخت‌شده':'Commission paid'
    };
    const dict = language === 'en' ? translations : Object.fromEntries(Object.entries(translations).map(([fa,en]) => [en,fa]));
    document.documentElement.lang = language; document.documentElement.dir = language === 'fa' ? 'rtl' : 'ltr';
    const apply = () => {
      const walker = document.createTreeWalker(document.querySelector('.dashboard'), NodeFilter.SHOW_TEXT);
      let node; while ((node = walker.nextNode())) { const raw = node.nodeValue; const trimmed = raw.trim(); if (dict[trimmed]) node.nodeValue = raw.replace(trimmed, dict[trimmed]); }
      document.querySelectorAll('.dashboard [placeholder], .dashboard [aria-label], .dashboard [title]').forEach((el) => ['placeholder','aria-label','title'].forEach((attr) => { const val = el.getAttribute(attr); if (dict[val]) el.setAttribute(attr, dict[val]); }));
    };
    apply(); const observer = new MutationObserver(apply); const root = document.querySelector('.dashboard'); if (root) observer.observe(root, {subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:['placeholder','aria-label','title']});
    return () => observer.disconnect();
  }, [language]);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(''), 3000); return () => window.clearTimeout(timer); }, [notice]);
  function onTouchStart(event) { if (window.scrollY === 0) setTouchStartY(event.touches[0].clientY); }
  function onTouchEnd(event) { if (touchStartY !== null && event.changedTouches[0].clientY - touchStartY > 85 && window.scrollY === 0 && !loading) loadData(); setTouchStartY(null); }

  const periodOrders = useMemo(() => orders.filter((order) => (!fromDate || order.order_date >= fromDate) && (!toDate || order.order_date <= toDate)), [orders, fromDate, toDate]);
  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    return periodOrders.filter((order) => !query || [order.order_number, order.notes, order.status].some((v) => String(v ?? '').toLowerCase().includes(query)));
  }, [periodOrders, search]);
  const periodExpenses = useMemo(() => expenses.filter((e) => (!fromDate || e.expense_date >= fromDate) && (!toDate || e.expense_date <= toDate)), [expenses, fromDate, toDate]);
  const stats = useMemo(() => {
    const active = periodOrders.filter((o) => o.status !== 'cancelled');
    const sum = (key) => active.reduce((total, o) => total + number(o[key]), 0);
    const fare = sum('fare');
    const direct = sum('cash_received') + sum('card_transfer');
    const personalPurchase = sum('personal_purchase');
    return { count: active.length, invoices: sum('invoice_amount'), fare, commission: fare * .2, direct, pos: sum('office_pos'), personalPurchase };
  }, [periodOrders]);

  function resetOrderForm() { setOrderForm(emptyOrder()); setEditingOrder(null); setShowOrderForm(false); }
  function startEditOrder(order) {
    setEditingOrder(order.id);
    setOrderForm({ ...emptyOrder(), ...order, direct_received: String(number(order.cash_received) + number(order.card_transfer)), direct_type: number(order.card_transfer) > 0 ? 'card' : 'cash', fare: String(order.fare ?? ''), invoice_amount: String(order.invoice_amount ?? ''), office_pos: String(order.office_pos ?? ''), personal_purchase: String(order.personal_purchase ?? ''), personal_purchase_in_pos: Boolean(order.personal_purchase_in_pos) });
    setShowOrderForm(true); setTab('orders'); window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function saveOrder(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const payload = { user_id: user.id, order_number: normalizeDigits(orderForm.order_number).trim(), order_date: orderForm.order_date, order_time: orderForm.order_time || null, fare: number(normalizeDigits(orderForm.fare)), invoice_amount: number(normalizeDigits(orderForm.invoice_amount)), cash_received: orderForm.direct_type === 'cash' ? number(normalizeDigits(orderForm.direct_received)) : 0, card_transfer: orderForm.direct_type === 'card' ? number(normalizeDigits(orderForm.direct_received)) : 0, office_pos: number(normalizeDigits(orderForm.office_pos)), personal_purchase: number(normalizeDigits(orderForm.personal_purchase)), personal_purchase_in_pos: Boolean(orderForm.personal_purchase_in_pos), status: orderForm.status, notes: orderForm.notes.trim() };
      const result = editingOrder ? await supabase.from('orders').update(payload).eq('id', editingOrder).eq('user_id', user.id) : await supabase.from('orders').insert(payload);
      if (result.error) throw result.error;
      setNotice(editingOrder ? 'سفارش ویرایش شد.' : 'سفارش ثبت شد.'); resetOrderForm(); await loadData();
    } catch (err) { setError(err.message || 'ذخیره سفارش انجام نشد.'); }
    finally { setBusy(false); }
  }
  async function deleteOrder(order) {
    if (!window.confirm(`سفارش ${order.order_number || 'بدون شماره'} حذف شود؟`)) return;
    setError(''); setNotice('');
    const { error: deleteError } = await supabase.from('orders').delete().eq('id', order.id).eq('user_id', user.id);
    if (deleteError) { setError(deleteError.message); return; }
    setNotice('سفارش حذف شد.'); await loadData();
  }

  function resetExpenseForm() { setExpenseForm(emptyExpense()); setEditingExpense(null); setShowExpenseForm(false); }
  function startEditExpense(expense) {
    setEditingExpense(expense.id); setExpenseForm({ ...emptyExpense(), ...expense, amount: String(expense.amount ?? '') });
    setShowExpenseForm(true); setTab('motorcycle'); window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function saveExpense(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const payload = { user_id: user.id, expense_date: expenseForm.expense_date, category: expenseForm.category, amount: number(normalizeDigits(expenseForm.amount)), description: expenseForm.description.trim(), odometer_km: null, next_service_km: null };
      const result = editingExpense ? await supabase.from('motorcycle_expenses').update(payload).eq('id', editingExpense).eq('user_id', user.id) : await supabase.from('motorcycle_expenses').insert(payload);
      if (result.error) throw result.error;
      setNotice(editingExpense ? 'هزینه ویرایش شد.' : 'هزینه ثبت شد.'); resetExpenseForm(); await loadData();
    } catch (err) { setError(err.message || 'ذخیره هزینه انجام نشد.'); }
    finally { setBusy(false); }
  }
  async function deleteExpense(expense) {
    if (!window.confirm('این هزینه حذف شود؟')) return;
    const { error: deleteError } = await supabase.from('motorcycle_expenses').delete().eq('id', expense.id).eq('user_id', user.id);
    if (deleteError) { setError(deleteError.message); return; }
    setNotice('هزینه حذف شد.'); await loadData();
  }

  async function saveSettlement(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const payload = { user_id: user.id, period_start: settlementForm.period_start, period_end: settlementForm.period_end, office_transfer_received: number(settlementForm.office_transfer_received), cash_handed_over: number(settlementForm.cash_handed_over), commission_paid: number(settlementForm.commission_paid), notes: settlementForm.notes.trim() };
      const { error: insertError } = await supabase.from('settlements').insert(payload);
      if (insertError) throw insertError;
      setNotice('تسویه ثبت شد.'); setSettlementForm(emptySettlement()); setShowSettlementForm(false); await loadData();
    } catch (err) { setError(err.message || 'ثبت تسویه انجام نشد.'); }
    finally { setBusy(false); }
  }

  function exportOrders() {
    csvDownload('courier-orders.csv', [['شماره سفارش','تاریخ','ساعت','کرایه','فاکتور','نقد دریافتی','کارت به کارت','پوز دفتر','بازپرداخت خرید شخصی','وضعیت','یادداشت'], ...orders.map((o) => [o.order_number,jalaliDate(o.order_date),o.order_time,o.fare,o.invoice_amount,o.cash_received,o.card_transfer,o.office_pos,o.personal_purchase,o.status,o.notes])]);
  }
  function exportExpenses() {
    csvDownload('motorcycle-expenses.csv', [['تاریخ','دسته','مبلغ','شرح'], ...expenses.map((e) => [jalaliDate(e.expense_date),expenseCategories[e.category] || e.category,e.amount,e.description])]);
  }

  const periodSettlements = settlements.filter((s) => (!fromDate || s.period_end >= fromDate) && (!toDate || s.period_start <= toDate));
  const actualOfficePaid = periodSettlements.reduce((sum, s) => sum + number(s.office_transfer_received), 0);
  const commissionActuallyPaid = periodSettlements.reduce((sum, s) => sum + number(s.commission_paid), 0);
  // Fare reconciliation only: total fare = direct cash/card collections + office transfers.
  // Store invoices, personal purchases, office POS and commission remain separate accounts.
  const fareSettlementDifference = stats.fare - stats.direct - actualOfficePaid;
  const nav = [
    ['overview', 'داشبورد', 'overview'], ['orders', 'سفارش‌ها', 'orders'],
    ['motorcycle', 'موتور', 'motorcycle'], ['accounts', 'حساب‌وکتاب', 'accounts']
  ];

  return (
    <main className="dashboard">
      <header className="topbar">
        <div className="brand"><div className="brand-mark">CL</div><div><strong>Courier Ledger</strong><small>دفتر حساب پیک موتوری</small></div></div>
        <div className="user-tools"><span className="user-email">{user.email}</span><button className="ghost-button language-button" type="button" onClick={() => setLanguage(language === 'fa' ? 'en' : 'fa')} aria-label="Change language">{language === 'fa' ? 'English' : 'فارسی'}</button><button className="ghost-button" onClick={onSignOut}>خروج</button></div>
      </header>
      <nav className="tabbar" aria-label="بخش‌های برنامه">
        {nav.map(([id, label, icon]) => <button key={id} className={`tab-button ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}><Icon name={icon}/>{label}</button>)}
      </nav>

      <section className="page-content" key={tab} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div className="page-heading">
          <div><p className="eyebrow">COURIER WORKSPACE</p><h1>{nav.find(([id]) => id === tab)?.[1]}</h1><p className="muted">اطلاعات مالی و کاری خودت رو مدیریت کن.</p></div>
          <button type="button" className="refresh-icon-button" aria-label="تازه‌سازی اطلاعات" title="تازه‌سازی اطلاعات" disabled={loading} onClick={loadData}><Icon name="refresh" size={16}/></button>
        </div>
        {error && <div className="alert error" role="alert">{error}</div>}
        {notice && <div className="alert success" role="status">{notice}</div>}
        {loading && <div className="panel loading-panel"><span className="loading-dot"/>در حال دریافت اطلاعات...</div>}

        {!loading && tab === 'overview' && <>
          <div className="filter-row panel"><label>از تاریخ<JalaliDateInput label="از تاریخ شمسی" value={fromDate} onChange={setFromDate}/></label><label>تا تاریخ<JalaliDateInput label="تا تاریخ شمسی" value={toDate} onChange={setToDate}/></label></div>
          <div className="stats-grid">
            <Stat label="تعداد سفارش" value={money(stats.count)} unit="مورد"/><Stat label="مجموع فاکتور فروشگاه‌ها" value={money(stats.invoices)}/><Stat label="مجموع کرایه" value={money(stats.fare)} featured/><Stat label="دریافتی نقدی و کارت‌به‌کارت" value={money(stats.direct)}/><Stat label="واریزی دفتر به تو" value={money(actualOfficePaid)}/><Stat label="کسری / اضافه‌دریافت کرایه" value={money(fareSettlementDifference)} featured/><Stat label="خرید شخصی مشتری" value={money(stats.personalPurchase)}/><Stat label="پوز دفتر" value={money(stats.pos)}/><Stat label="کمیسیون ۲۰٪ (مستقل)" value={money(stats.commission)}/>
          </div>
          <p className="muted footnote">مبالغ بر اساس تومان هستند. هزینه‌های موتور در محاسبات درآمد و حساب دفتر وارد نمی‌شوند.</p>
          <section className="panel"><div className="section-heading"><h2>آخرین سفارش‌ها</h2><button className="primary-button small" onClick={() => { resetOrderForm(); setShowOrderForm(true); setTab('orders'); }}><Icon name="plus"/> سفارش جدید</button></div><OrderTable orders={filteredOrders.slice(0,5)} onEdit={startEditOrder} onDelete={deleteOrder}/></section>
        </>}

        {!loading && tab === 'orders' && <>
          <div className="toolbar panel"><input aria-label="جست‌وجوی سفارش" placeholder="جست‌وجوی شماره سفارش یا یادداشت..." value={search} onChange={(e) => setSearch(e.target.value)}/><button className="primary-button" onClick={() => { if (showOrderForm) resetOrderForm(); else { setOrderForm(emptyOrder()); setEditingOrder(null); setShowOrderForm(true); } }}><Icon name={showOrderForm ? 'close' : 'plus'}/>{showOrderForm ? 'بستن فرم' : 'ثبت سفارش'}</button><ExportMenu onCsv={exportOrders} onPdf={printPage} /></div>
          <div className="filter-row panel"><label>از تاریخ<JalaliDateInput label="از تاریخ شمسی" value={fromDate} onChange={setFromDate}/></label><label>تا تاریخ<JalaliDateInput label="تا تاریخ شمسی" value={toDate} onChange={setToDate}/></label></div>
          <div className={`form-reveal ${showOrderForm ? 'is-open' : ''}`}><form className="panel data-form" onSubmit={saveOrder}>
            <div className="section-heading"><h2>{editingOrder ? 'ویرایش سفارش' : 'سفارش جدید'}</h2><button type="button" className="icon-button" aria-label="بستن فرم" onClick={resetOrderForm}><Icon name="close"/></button></div>
            <div className="form-grid">
              <Field label="شماره سفارش"><input value={orderForm.order_number} onChange={(e) => setOrderForm({...orderForm,order_number:normalizeDigits(e.target.value)})} required/></Field>
              <Field label="تاریخ"><JalaliDateInput label="تاریخ سفارش شمسی" value={orderForm.order_date} onChange={(value) => setOrderForm({...orderForm,order_date:value})} required/></Field>
              <Field label="ساعت"><input type="time" value={orderForm.order_time || ''} onChange={(e) => setOrderForm({...orderForm,order_time:e.target.value})}/></Field>
              <Field label="کرایه پیک" currency><input type="text" inputMode="numeric" value={orderForm.fare} onChange={(e) => setOrderForm({...orderForm,fare:normalizeDigits(e.target.value)})} required/></Field>
              <Field label="مبلغ فاکتور مغازه" currency><input type="text" inputMode="numeric" value={orderForm.invoice_amount} onChange={(e) => setOrderForm({...orderForm,invoice_amount:normalizeDigits(e.target.value)})}/></Field>
              <Field label="مبلغ دریافتی مستقیم" currency><input type="text" inputMode="numeric" value={orderForm.direct_received} onChange={(e) => setOrderForm({...orderForm,direct_received:normalizeDigits(e.target.value)})}/></Field>
              <Field label="نوع دریافت مستقیم"><select value={orderForm.direct_type} onChange={(e) => setOrderForm({...orderForm,direct_type:e.target.value})}><option value="cash">نقدی</option><option value="card">کارت‌به‌کارت</option></select></Field>
              <Field label="کل مبلغ پوز دفتر (فاکتور، کرایه و در صورت وجود خرید شخصی)" currency><input type="text" inputMode="numeric" value={orderForm.office_pos} onChange={(e) => setOrderForm({...orderForm,office_pos:normalizeDigits(e.target.value)})}/></Field>
              <Field label="مبلغ خرید مشتری که پیک از جیب پرداخت کرده" currency><input type="text" inputMode="numeric" value={orderForm.personal_purchase} onChange={(e) => setOrderForm({...orderForm,personal_purchase:normalizeDigits(e.target.value)})}/></Field>
              <label className="checkbox-field"><input type="checkbox" checked={!Boolean(orderForm.personal_purchase_in_pos)} onChange={(e) => setOrderForm({...orderForm,personal_purchase_in_pos:!e.target.checked})}/> خرید مشتری را از جیب خودم پرداخت کرده‌ام (مستقل ثبت شود)</label>
              <Field label="وضعیت"><select value={orderForm.status} onChange={(e) => setOrderForm({...orderForm,status:e.target.value})}><option value="pending">در انتظار تسویه</option><option value="settled">تسویه‌شده</option><option value="cancelled">لغوشده</option></select></Field>
              <Field label="یادداشت"><input value={orderForm.notes} onChange={(e) => setOrderForm({...orderForm,notes:e.target.value})}/></Field>
            </div>
            <p className="muted footnote">دریافتی مستقیم فقط یکی از دو نوع نقدی یا کارت‌به‌کارت است. خرید شخصی مشتری، فاکتور فروشگاه و پوز دفتر جداگانه ثبت می‌شوند و در تطبیق کرایه وارد نمی‌شوند.</p>
            <div className="form-actions"><button className="primary-button" disabled={busy}>{busy ? 'در حال ذخیره...' : 'ذخیره سفارش'}</button><button type="button" className="ghost-button" onClick={resetOrderForm}>لغو و بستن</button></div>
          </form></div>
          <section className="panel"><div className="section-heading"><h2>فهرست سفارش‌ها</h2><span className="muted">{money(filteredOrders.length)} مورد</span></div><OrderTable orders={filteredOrders} onEdit={startEditOrder} onDelete={deleteOrder}/></section>
        </>}

        {!loading && tab === 'motorcycle' && <>
          <div className="stats-grid"><Stat label={`هزینه موتور در بازه ${jalaliDate(fromDate)} تا ${jalaliDate(toDate)}`} value={money(periodExpenses.reduce((sum, e) => sum + number(e.amount), 0))} featured/></div>
          <div className="toolbar panel"><button className="primary-button" onClick={() => { if (showExpenseForm) resetExpenseForm(); else { setExpenseForm(emptyExpense()); setEditingExpense(null); setShowExpenseForm(true); } }}><Icon name={showExpenseForm ? 'close' : 'plus'}/>{showExpenseForm ? 'بستن فرم' : 'ثبت هزینه موتور'}</button><ExportMenu onCsv={exportExpenses} onPdf={printPage} /></div>
          <div className={`form-reveal ${showExpenseForm ? 'is-open' : ''}`}><form className="panel data-form" onSubmit={saveExpense}>
            <div className="section-heading"><h2>{editingExpense ? 'ویرایش هزینه' : 'هزینه جدید'}</h2><button type="button" className="icon-button" aria-label="بستن فرم" onClick={resetExpenseForm}><Icon name="close"/></button></div>
            <div className="form-grid"><Field label="تاریخ"><JalaliDateInput label="تاریخ هزینه شمسی" value={expenseForm.expense_date} onChange={(value) => setExpenseForm({...expenseForm,expense_date:value})} required/></Field><Field label="دسته‌بندی"><select value={expenseForm.category} onChange={(e) => setExpenseForm({...expenseForm,category:e.target.value})}>{Object.entries(expenseCategories).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></Field><Field label="مبلغ" currency><input type="text" inputMode="numeric" value={expenseForm.amount} onChange={(e) => setExpenseForm({...expenseForm,amount:normalizeDigits(e.target.value)})} required/></Field><Field label="شرح هزینه"><input value={expenseForm.description} onChange={(e) => setExpenseForm({...expenseForm,description:e.target.value})} placeholder="مثلاً روغن موتور"/></Field></div>
            <div className="form-actions"><button className="primary-button" disabled={busy}>{busy ? 'در حال ذخیره...' : 'ذخیره هزینه'}</button><button type="button" className="ghost-button" onClick={resetExpenseForm}>لغو و بستن</button></div>
          </form></div>
          <section className="panel"><h2>سوابق هزینه موتور</h2>{expenses.length === 0 ? <Empty text="هنوز هزینه‌ای ثبت نشده."/> : <div className="table-wrap"><table><thead><tr><th>تاریخ</th><th>دسته</th><th>مبلغ</th><th>شرح</th><th>عملیات</th></tr></thead><tbody>{expenses.map((e) => <tr key={e.id}><td>{jalaliDate(e.expense_date)}</td><td>{expenseCategories[e.category] || e.category}</td><td>{money(e.amount)}</td><td>{e.description || '—'}</td><td><div className="row-actions"><button className="text-button" onClick={() => startEditExpense(e)}><Icon name="edit"/> ویرایش</button><button className="text-button danger-text" onClick={() => deleteExpense(e)}><Icon name="trash"/> حذف</button></div></td></tr>)}</tbody></table></div>}</section>
        </>}

        {!loading && tab === 'accounts' && <>
          <div className="toolbar panel"><div><h2>تسویه‌ها و گزارش مالی</h2><p className="muted">سوابق تسویه با دفتر و جمع‌بندی عملکردت</p></div><button className="primary-button" onClick={() => { if (showSettlementForm) { setSettlementForm(emptySettlement()); setShowSettlementForm(false); } else { setSettlementForm(emptySettlement()); setShowSettlementForm(true); } }}><Icon name={showSettlementForm ? 'close' : 'plus'}/>{showSettlementForm ? 'بستن فرم' : 'ثبت تسویه'}</button></div>
          <div className={`form-reveal ${showSettlementForm ? 'is-open' : ''}`}><form className="panel data-form" onSubmit={saveSettlement}>
            <div className="section-heading"><h2>ثبت تسویه با دفتر</h2><button type="button" className="icon-button" aria-label="بستن فرم" onClick={() => { setSettlementForm(emptySettlement()); setShowSettlementForm(false); }}><Icon name="close"/></button></div>
            <div className="form-grid"><Field label="شروع دوره"><JalaliDateInput label="شروع دوره شمسی" required value={settlementForm.period_start} onChange={(value) => setSettlementForm({...settlementForm,period_start:value})}/></Field><Field label="پایان دوره"><JalaliDateInput label="پایان دوره شمسی" required value={settlementForm.period_end} onChange={(value) => setSettlementForm({...settlementForm,period_end:value})}/></Field><Field label="واریزی دفتر به تو" currency><input type="text" inputMode="numeric" required value={settlementForm.office_transfer_received} onChange={(e) => setSettlementForm({...settlementForm,office_transfer_received:normalizeDigits(e.target.value)})}/></Field><Field label="پول نقد تحویل‌داده‌شده به دفتر" currency><input type="text" inputMode="numeric" required value={settlementForm.cash_handed_over} onChange={(e) => setSettlementForm({...settlementForm,cash_handed_over:normalizeDigits(e.target.value)})}/></Field><Field label="کمیسیون پرداخت‌شده" currency><input type="text" inputMode="numeric" required value={settlementForm.commission_paid} onChange={(e) => setSettlementForm({...settlementForm,commission_paid:normalizeDigits(e.target.value)})}/></Field><Field label="یادداشت"><input value={settlementForm.notes} onChange={(e) => setSettlementForm({...settlementForm,notes:e.target.value})}/></Field></div>
            <div className="form-actions"><button className="primary-button" disabled={busy}>{busy ? 'در حال ذخیره...' : 'ثبت تسویه'}</button><button type="button" className="ghost-button" onClick={() => { setSettlementForm(emptySettlement()); setShowSettlementForm(false); }}>لغو و بستن</button></div>
          </form></div>
          <section className="panel"><h2>گزارش بازه انتخاب‌شده</h2><div className="filter-row report-filters"><label>از تاریخ<JalaliDateInput label="از تاریخ شمسی" value={fromDate} onChange={setFromDate}/></label><label>تا تاریخ<JalaliDateInput label="تا تاریخ شمسی" value={toDate} onChange={setToDate}/></label></div><div className="stats-grid"><Stat label="تعداد سفارش" value={money(stats.count)} unit="مورد"/><Stat label="مجموع فاکتور فروشگاه‌ها" value={money(stats.invoices)}/><Stat label="مجموع کرایه" value={money(stats.fare)} featured/><Stat label="دریافتی نقدی و کارت‌به‌کارت" value={money(stats.direct)}/><Stat label="واریزی دفتر به تو" value={money(actualOfficePaid)}/><Stat label="کسری / اضافه‌دریافت کرایه" value={money(fareSettlementDifference)} featured/><Stat label="خرید شخصی مشتری" value={money(stats.personalPurchase)}/><Stat label="مجموع پوز دفتر" value={money(stats.pos)}/><Stat label="کمیسیون ۲۰٪ (مستقل)" value={money(stats.commission)}/><Stat label="کمیسیون پرداخت‌شده" value={money(commissionActuallyPaid)}/></div><div className="toolbar export-toolbar"><ExportMenu onCsv={exportOrders} onPdf={printPage} label="خروجی سفارش‌ها"/><ExportMenu onCsv={exportExpenses} onPdf={printPage} label="خروجی هزینه‌ها"/></div></section>
          <section className="panel"><h2>تفکیک هزینه‌های موتور</h2>{Object.entries(expenseCategories).map(([key,label]) => { const total = periodExpenses.filter((e) => e.category === key).reduce((sum,e) => sum + number(e.amount),0); return <div className="report-line" key={key}><span>{label}</span><strong>{money(total)} تومان</strong></div>; })}</section>
          <section className="panel"><h2>تاریخچه تسویه‌ها</h2>{settlements.length === 0 ? <Empty text="هنوز تسویه‌ای ثبت نشده."/> : <div className="table-wrap"><table><thead><tr><th>شروع</th><th>پایان</th><th>واریزی دفتر</th><th>نقد تحویلی</th><th>کمیسیون پرداختی</th><th>یادداشت</th></tr></thead><tbody>{settlements.map((s) => <tr key={s.id}><td>{jalaliDate(s.period_start)}</td><td>{jalaliDate(s.period_end)}</td><td>{money(s.office_transfer_received)}</td><td>{money(s.cash_handed_over)}</td><td>{money(s.commission_paid)}</td><td>{s.notes || '—'}</td></tr>)}</tbody></table></div>}<p className="muted footnote">مبنای تطبیق کرایه: مجموع کرایه باید برابر مجموع واریزی دفتر به پیک و دریافتی نقدی و کارت‌به‌کارت باشد. اختلاف این دو طرف به‌صورت مستقل نمایش داده می‌شود. فاکتور فروشگاه‌ها، خرید شخصی مشتری و پوز دفتر حساب‌های جداگانه‌اند و وارد تطبیق کرایه نمی‌شوند. کمیسیون ۲۰٪ نیز مستقل است و از تسویه کرایه کم نمی‌شود. هزینه‌های موتور جداگانه هستند.</p></section>
        </>}
      </section>
      <footer className="app-footer">Courier Ledger · نسخه ۴ آزمایشی · اطلاعات حساب شخصی تو</footer>
    </main>
  );
}

function ExportMenu({ onCsv, onPdf, label = 'خروجی' }) {
  const [open, setOpen] = useState(false);
  return <div className="export-menu"><button className="ghost-button" onClick={() => setOpen((v) => !v)}><Icon name="download"/>{label}</button>{open && <div className="export-options"><button onClick={() => { onCsv(); setOpen(false); }}>دانلود CSV / اکسل</button><button onClick={() => { onPdf(); setOpen(false); }}>چاپ / ذخیره PDF</button></div>}</div>;
}

function Stat({ label, value, featured = false, unit = 'تومان' }) {
  return <article className={`stat-card ${featured ? 'featured' : ''}`}><span>{label}</span><strong>{value}</strong><small>{unit}</small></article>;
}
function Field({ label, children, currency = false }) {
  return <label className={`field ${currency ? 'field-currency' : ''}`}><span>{label}</span>{currency ? <div className="money-input-wrap">{children}<span className="money-unit">تومان</span></div> : children}</label>;
}
function Empty({ text }) { return <div className="empty-state">{text}</div>; }
function OrderTable({ orders, onEdit, onDelete }) {
  if (!orders.length) return <Empty text="سفارشی در این بازه پیدا نشد."/>;
  return <div className="table-wrap"><table><thead><tr><th>شماره</th><th>تاریخ</th><th>کرایه</th><th>فاکتور</th><th>وضعیت</th><th>عملیات</th></tr></thead><tbody>{orders.map((o) => <tr key={o.id}><td>{o.order_number || '—'}</td><td>{jalaliDate(o.order_date)}</td><td>{money(o.fare)}</td><td>{money(o.invoice_amount)}</td><td><span className={`status status-${o.status}`}>{{ pending: 'در انتظار', settled: 'تسویه‌شده', cancelled: 'لغوشده' }[o.status] || o.status}</span></td><td><div className="row-actions"><button className="text-button" onClick={() => onEdit(o)}><Icon name="edit"/> ویرایش</button><button className="text-button danger-text" onClick={() => onDelete(o)}><Icon name="trash"/> حذف</button></div></td></tr>)}</tbody></table></div>;
}
