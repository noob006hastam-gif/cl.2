import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { version as APP_VERSION } from '../package.json';
import {
  computeReconciliation, computeStats, dailyBreakdown, expensesInPeriod, inRange, ordersInPeriod,
  partialSettlements, reconciliationState, settlementsInPeriod,
} from './lib/calc';
import { EXPENSE_CATEGORIES, friendlyError, money, pctLabel, STATUS_LABELS } from './lib/format';
import { copyText, printPage, saveCsv, shareText } from './lib/exporter';
import { AppPlugin, haptic, isNativeApp } from './lib/native';
import { useOnline, useScrollCompact, useTheme } from './lib/hooks';
import { weekTrend } from './lib/trend';
import { jalaliDate, monthStartIso, periodLabel, periodPresets, todayIso } from './lib/jalali';
import { useLedger } from './lib/useLedger';
import { SettingsContext, useSettingsState } from './lib/settings';
import { supabase } from './supabase';
import { ConfirmDialog, Empty, Icon, Menu, Skeleton, Toast } from './components/ui';
import PeriodBar from './components/PeriodBar';
import OrderSheet from './components/OrderSheet';
import ExpenseSheet from './components/ExpenseSheet';
import SettlementSheet from './components/SettlementSheet';
import ImportSheet from './components/ImportSheet';
import SettingsSheet from './components/SettingsSheet';
import Overview from './tabs/Overview';
import Orders from './tabs/Orders';
import Motorcycle from './tabs/Motorcycle';
import Accounts from './tabs/Accounts';

const TABS = [
  { id: 'overview', label: 'داشبورد', icon: 'overview', title: 'داشبورد' },
  { id: 'orders', label: 'سفارش‌ها', icon: 'orders', title: 'سفارش‌ها' },
  { id: 'motorcycle', label: 'موتور', icon: 'motorcycle', title: 'هزینه‌های موتور' },
  { id: 'accounts', label: 'حساب‌وکتاب', icon: 'accounts', title: 'حساب‌وکتاب با دفتر' },
];

const PRIMARY = {
  overview: { label: 'سفارش جدید', sheet: 'order' },
  orders: { label: 'سفارش جدید', sheet: 'order' },
  motorcycle: { label: 'هزینهٔ جدید', sheet: 'expense' },
  accounts: { label: 'ثبت تسویه', sheet: 'settlement' },
};

const ORDER_HEADER = ['شماره سفارش', 'تاریخ شمسی', 'ساعت', 'وضعیت', 'کرایه', 'فاکتور مغازه', 'نقدی', 'کارت‌به‌کارت', 'پوز دفتر', 'خرید شخصی', 'خرید شخصی داخل پوز', 'یادداشت'];

const orderRow = (o) => [
  o.order_number, jalaliDate(o.order_date), (o.order_time || '').slice(0, 5), STATUS_LABELS[o.status] || o.status,
  o.fare, o.invoice_amount, o.cash_received, o.card_transfer, o.office_pos, o.personal_purchase,
  o.personal_purchase_in_pos ? 'بله' : 'خیر', o.notes || '',
];

export default function Dashboard({ user, onSignOut }) {
  const ledger = useLedger(user);
  const { settings, update, reset, sync } = useSettingsState(user);
  const [theme, toggleTheme] = useTheme(settings.theme, (value) => update({ theme: value }));
  const online = useOnline();
  const fabCompact = useScrollCompact(settings.fabCollapse);
  const rate = settings.commissionRate / 100;
  const [tab, setTab] = useState(settings.startTab);
  const [period, setPeriod] = useState(() => {
    const preset = periodPresets().find((p) => p.id === settings.defaultPeriod) || periodPresets()[0];
    return { from: preset.from, to: preset.to };
  });
  const [sheet, setSheet] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [confirmState, setConfirmState] = useState(null);
  const confirmResolver = useRef(null);

  /* ───────── اعلان‌ها و تأیید ───────── */
  const notify = useCallback((type, text, action) => {
    if (type === 'success') haptic('success');
    else if (type === 'error') haptic('error');
    setToast({ id: Date.now() + Math.random(), type, text, action });
  }, []);
  useEffect(() => {
    if (!toast) return undefined;
    const ms = toast.type === 'error' ? 9000 : toast.action ? 7000 : 4200;
    const timer = setTimeout(() => setToast(null), ms);
    return () => clearTimeout(timer);
  }, [toast]);

  const ask = useCallback((options) => new Promise((resolve) => {
    if (options.danger) haptic('warning');
    confirmResolver.current = resolve;
    setConfirmState(options);
  }), []);
  const settleConfirm = useCallback((value) => {
    confirmResolver.current?.(value);
    confirmResolver.current = null;
    setConfirmState(null);
  }, []);

  /* ───────── محاسبات (منطق اصلی در lib/calc.js) ───────── */
  const range = useMemo(
    () => (period.from && period.to && period.from > period.to ? { from: period.to, to: period.from } : period),
    [period],
  );
  const periodOrders = useMemo(() => ordersInPeriod(ledger.orders, range.from, range.to), [ledger.orders, range]);
  const periodExpenses = useMemo(() => expensesInPeriod(ledger.expenses, range.from, range.to), [ledger.expenses, range]);
  const stats = useMemo(() => computeStats(periodOrders, rate), [periodOrders, rate]);
  const periodSettlements = useMemo(() => settlementsInPeriod(ledger.settlements, range.from, range.to), [ledger.settlements, range]);
  const partial = useMemo(() => partialSettlements(periodSettlements, range.from, range.to), [periodSettlements, range]);
  const rec = useMemo(() => computeReconciliation(stats, periodSettlements), [stats, periodSettlements]);
  const daily = useMemo(() => dailyBreakdown(periodOrders, rate), [periodOrders, rate]);
  const trend = useMemo(() => weekTrend(ledger.orders), [ledger.orders]);
  const existingNumbers = useMemo(() => new Set(ledger.orders.map((o) => String(o.order_number))), [ledger.orders]);

  /* ───────── ناوبری ───────── */
  const goTab = useCallback((id) => { haptic('light'); setTab(id); window.scrollTo({ top: 0 }); }, []);
  const uiRef = useRef({});
  uiRef.current = { sheet: Boolean(sheet), confirm: Boolean(confirmState), tab };

  // دکمهٔ Back / ژست لبهٔ اندروید: اول دیالوگ را ببندد، بعد برگردد به داشبورد، و برای خروج دو بار لازم باشد.
  // در APK از رویداد رسمی افزونهٔ App استفاده می‌شود (ترفند تاریخچهٔ مرورگر در WebView نادیده گرفته می‌شد).
  const lastBack = useRef(0);
  useEffect(() => {
    const handleBack = () => {
      const ui = uiRef.current;
      if (ui.confirm) { settleConfirm(false); return; }
      if (ui.sheet) { setSheet(null); return; }
      if (ui.tab !== 'overview') { setTab('overview'); return; }
      const now = Date.now();
      if (now - lastBack.current < 2200) { AppPlugin.exitApp().catch(() => {}); return; }
      lastBack.current = now;
      notify('info', 'برای خروج، یک بار دیگر Back را بزن.');
    };

    if (isNativeApp()) {
      let handle = null;
      let alive = true;
      AppPlugin.addListener('backButton', handleBack)
        .then((h) => { if (alive) handle = h; else h.remove(); })
        .catch(() => {});
      return () => { alive = false; handle?.remove(); };
    }

    // وب (مرورگر): ورودی نگهبان در تاریخچه
    window.history.replaceState({ cl: 'root' }, '');
    window.history.pushState({ cl: 'app' }, '');
    let timer;
    const rearm = () => window.history.pushState({ cl: 'app' }, '');
    const onPop = () => {
      if (window.history.state?.cl !== 'root') return;
      const ui = uiRef.current;
      if (ui.confirm) { settleConfirm(false); rearm(); return; }
      if (ui.sheet) { setSheet(null); rearm(); return; }
      if (ui.tab !== 'overview') { setTab('overview'); rearm(); return; }
      notify('info', 'برای خروج، یک بار دیگر Back را بزن.');
      timer = setTimeout(() => { if (window.history.state?.cl === 'root') rearm(); }, 2200);
    };
    window.addEventListener('popstate', onPop);
    return () => { window.removeEventListener('popstate', onPop); clearTimeout(timer); };
  }, [notify, settleConfirm]);

  // کشیدن صفحه به پایین برای به‌روزرسانی (فقط وقتی بالای صفحه‌ایم و دیالوگی باز نیست)
  const { reload } = ledger;
  useEffect(() => {
    let startY = null;
    let startX = 0;
    const onStart = (event) => {
      const blocked = window.scrollY > 0 || uiRef.current.sheet || uiRef.current.confirm
        || event.target.closest?.('input, textarea, select, .menu-list');
      if (blocked) { startY = null; return; }
      startY = event.touches[0].clientY;
      startX = event.touches[0].clientX;
    };
    const onEnd = (event) => {
      if (startY === null) return;
      const touch = event.changedTouches[0];
      const dy = touch.clientY - startY;
      const dx = Math.abs(touch.clientX - startX);
      startY = null;
      if (dy > 120 && dx < 50) reload();
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchend', onEnd, { passive: true });
    return () => { window.removeEventListener('touchstart', onStart); window.removeEventListener('touchend', onEnd); };
  }, [reload]);

  /* ───────── ثبت و ویرایش ───────── */
  const focusDay = (date) => setPeriod({ from: date, to: date });

  async function saveOrder(payload, { editingId, again }) {
    if (!editingId && existingNumbers.has(payload.order_number)) {
      const ok = await ask({
        title: 'شمارهٔ سفارش تکراری',
        text: `سفارشی با شمارهٔ ${payload.order_number} قبلاً ثبت شده. باز هم ثبت شود؟`,
        confirmLabel: 'بله، ثبت شود',
      });
      if (!ok) return false;
    }
    setBusy(true);
    const result = await ledger.saveOrder(payload, editingId);
    setBusy(false);
    if (!result.ok) { notify('error', result.error); return false; }
    if (!inRange(payload.order_date, range.from, range.to)) {
      notify('success', 'ثبت شد، ولی در بازهٔ فعلی دیده نمی‌شود.', { label: 'نمایش آن روز', onClick: () => focusDay(payload.order_date) });
    } else {
      notify('success', editingId ? 'تغییرات ذخیره شد.' : 'سفارش ثبت شد.');
    }
    if (!again) setSheet(null);
    return true;
  }

  async function saveExpense(payload, editingId) {
    setBusy(true);
    const result = await ledger.saveExpense(payload, editingId);
    setBusy(false);
    if (!result.ok) { notify('error', result.error); return; }
    if (!inRange(payload.expense_date, range.from, range.to)) {
      notify('success', 'ثبت شد، ولی در بازهٔ فعلی دیده نمی‌شود.', { label: 'نمایش آن روز', onClick: () => focusDay(payload.expense_date) });
    } else {
      notify('success', editingId ? 'تغییرات ذخیره شد.' : 'هزینه ثبت شد.');
    }
    setSheet(null);
  }

  async function saveSettlement(payload, editingId) {
    const overlap = ledger.settlements.some(
      (s) => s.id !== editingId && s.period_start <= payload.period_end && s.period_end >= payload.period_start,
    );
    if (overlap) {
      const ok = await ask({
        title: 'هم‌پوشانی با تسویهٔ دیگر',
        text: 'دورهٔ این تسویه با یکی از تسویه‌های ثبت‌شده هم‌پوشانی دارد. در گزارش، هر دو کامل جمع می‌شوند؛ مطمئنی تکراری نیست؟',
        confirmLabel: 'ادامه',
      });
      if (!ok) return;
    }
    setBusy(true);
    const result = await ledger.saveSettlement(payload, editingId);
    setBusy(false);
    if (!result.ok) { notify('error', result.error); return; }
    notify('success', editingId ? 'تسویه ویرایش شد.' : 'تسویه ثبت شد.');
    setSheet(null);
  }

  async function importOrders(rows) {
    setBusy(true);
    const result = await ledger.importOrders(rows);
    setBusy(false);
    if (!result.ok) { notify('error', result.error); return false; }
    const dates = rows.map((r) => r.order_date).sort();
    const outside = dates.some((d) => !inRange(d, range.from, range.to));
    if (outside) setPeriod({ from: dates[0], to: dates[dates.length - 1] });
    notify('success', `${rows.length} سفارش ثبت شد${outside ? '؛ بازه روی تاریخ سفارش‌های واردشده تنظیم شد.' : '.'}`);
    return true;
  }

  /* ───────── حذف ───────── */
  async function deleteOrder(order) {
    const ok = await ask({ title: 'حذف سفارش', text: `سفارش ${order.order_number} برای همیشه حذف شود؟`, confirmLabel: 'حذف', danger: true });
    if (!ok) return;
    const result = await ledger.deleteOrders([order.id]);
    notify(result.ok ? 'success' : 'error', result.ok ? 'سفارش حذف شد.' : result.error);
  }

  async function deleteMany(ids, done) {
    const ok = await ask({ title: `حذف ${ids.length} سفارش`, text: 'این سفارش‌ها برای همیشه حذف می‌شوند و قابل بازگشت نیستند.', confirmLabel: 'حذف همه', danger: true });
    if (!ok) return;
    const result = await ledger.deleteOrders(ids);
    if (result.ok) done();
    notify(result.ok ? 'success' : 'error', result.ok ? `${ids.length} سفارش حذف شد.` : result.error);
  }

  async function deleteExpense(expense) {
    const ok = await ask({ title: 'حذف هزینه', text: `${EXPENSE_CATEGORIES[expense.category] || 'هزینه'} به مبلغ ${money(expense.amount)} تومان حذف شود؟`, confirmLabel: 'حذف', danger: true });
    if (!ok) return;
    const result = await ledger.deleteExpense(expense.id);
    notify(result.ok ? 'success' : 'error', result.ok ? 'هزینه حذف شد.' : result.error);
  }

  async function deleteSettlement(settlement) {
    const ok = await ask({ title: 'حذف تسویه', text: `تسویهٔ ${jalaliDate(settlement.period_start)} تا ${jalaliDate(settlement.period_end)} حذف شود؟ نتیجهٔ تطبیق‌ها تغییر می‌کند.`, confirmLabel: 'حذف', danger: true });
    if (!ok) return;
    const result = await ledger.deleteSettlement(settlement.id);
    notify(result.ok ? 'success' : 'error', result.ok ? 'تسویه حذف شد.' : result.error);
  }

  const focusSettlement = (s) => {
    setPeriod({ from: s.period_start, to: s.period_end });
    goTab('accounts');
    notify('success', 'بازه روی دورهٔ تسویه تنظیم شد.');
  };

  /* ───────── خروجی ───────── */
  const stamp = jalaliDate(todayIso()).replace(/\//g, '-');
  async function exportCsv(name, rows) {
    const result = await saveCsv(`${name}-${stamp}.csv`, rows);
    const messages = {
      download: ['success', 'فایل CSV آماده شد.'],
      share: ['success', 'فایل ساخته شد؛ در منوی اشتراک‌گذاری «ذخیره» یا یک برنامه را انتخاب کن.'],
      copied: ['info', 'ذخیرهٔ فایل ممکن نشد؛ محتوا کپی شد، در یک برنامهٔ یادداشت Paste کن.'],
      failed: ['error', 'ساخت خروجی انجام نشد.'],
    };
    notify(...messages[result]);
  }
  const exportOrders = (list, kind) => exportCsv(kind === 'all' ? 'orders-all' : 'orders', [ORDER_HEADER, ...(list || ledger.orders).map(orderRow)]);
  const exportExpenses = (list, kind) => exportCsv(kind === 'all' ? 'motorcycle-all' : 'motorcycle', [
    ['تاریخ شمسی', 'دسته', 'مبلغ', 'شرح'],
    ...list.map((e) => [jalaliDate(e.expense_date), EXPENSE_CATEGORIES[e.category] || e.category, e.amount, e.description || '']),
  ]);
  const exportAccounts = (kind) => {
    if (kind === 'orders-period') exportOrders(periodOrders, 'period');
    else if (kind === 'orders-all') exportOrders(null, 'all');
    else if (kind === 'expenses') exportExpenses(ledger.expenses, 'all');
    else exportCsv('settlements', [
      ['شروع دوره', 'پایان دوره', 'واریزی دفتر', 'نقد تحویل‌شده', 'کمیسیون پرداخت‌شده', 'یادداشت'],
      ...ledger.settlements.map((s) => [jalaliDate(s.period_start), jalaliDate(s.period_end), s.office_transfer_received, s.cash_handed_over, s.commission_paid, s.notes || '']),
    ]);
  };

  const summaryText = () => {
    const state = reconciliationState(rec.claim, settings.balanceTolerance);
    const line = state.kind === 'balanced' ? `تراز${state.residual ? ` (اختلاف جزئی ${money(Math.abs(state.residual))} تومان، کارمزد)` : ''}: کرایه و خرید شخصی با دریافتی و واریزی دفتر می‌خواند`
      : state.kind === 'short' ? `طلب از دفتر: ${money(state.amount)} تومان` : `اضافه‌دریافت: ${money(state.amount)} تومان`;
    return [
      `گزارش حساب پیک — ${periodLabel(range.from, range.to)}`,
      `تعداد سفارش: ${stats.count}`,
      `جمع کرایه: ${money(stats.fare)} تومان`,
      `کمیسیون ${pctLabel(settings.commissionRate)}: ${money(stats.commission)} تومان`,
      `کارکرد خالص: ${money(stats.net)} تومان`,
      `دریافتی مستقیم: ${money(stats.direct)} تومان (نقد ${money(stats.cash)} + کارت ${money(stats.card)})`,
      `خرید از جیب پیک: ${money(stats.personalPurchase)} تومان`,
      `نقد تحویلی به دفتر: ${money(rec.cashHandedOver)} تومان`,
      `واریزی دفتر: ${money(rec.officePaid)} تومان`,
      line,
      `کمیسیون پرداخت‌شده: ${money(rec.commissionPaid)} | مانده: ${money(rec.commissionRemaining)}`,
    ].join('\n');
  };
  const copySummary = async () => {
    const ok = await copyText(summaryText());
    notify(ok ? 'success' : 'error', ok ? 'خلاصهٔ گزارش کپی شد.' : 'کپی انجام نشد.');
  };
  const shareSummary = async () => {
    const result = await shareText(summaryText());
    if (result === 'copied') notify('success', 'خلاصهٔ گزارش کپی شد.');
    else if (result === 'failed') notify('error', 'ارسال انجام نشد.');
  };

  async function resetSettings() {
    const ok = await ask({ title: 'بازنشانی تنظیمات', text: 'همهٔ تنظیمات (ظاهر، نرخ کمیسیون، پیش‌فرض‌ها، …) به حالت اولیه برمی‌گردد. سفارش‌ها و حساب‌ها دست‌نخورده می‌مانند.', confirmLabel: 'بازنشانی' });
    if (ok) { reset(); notify('success', 'تنظیمات به پیش‌فرض برگشت.'); }
  }

  async function changePassword(password) {
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      return { ok: true };
    } catch (err) {
      return { ok: false, error: friendlyError(err, 'تغییر رمز انجام نشد.') };
    }
  }

  /* ───────── نمایش ───────── */
  const current = TABS.find((t) => t.id === tab);
  const primary = PRIMARY[tab];
  const openPrimary = () => { haptic('light'); setSheet({ type: primary.sheet }); };
  const defaultSettlementRange = range.from && range.to ? range : { from: monthStartIso(), to: todayIso() };

  let content;
  if (ledger.status === 'loading') content = <Skeleton />;
  else if (ledger.status === 'error') {
    content = (
      <Empty icon="alert" title="اطلاعات دریافت نشد" text={ledger.loadError}
        action={<button type="button" className="btn btn-primary" onClick={ledger.reload}>تلاش دوباره</button>} />
    );
  } else if (tab === 'overview') {
    content = (
      <Overview stats={stats} rec={rec} partial={partial} settlementCount={periodSettlements.length} periodOrders={periodOrders} trend={trend}
        onAddOrder={() => setSheet({ type: 'order' })} onEditOrder={(order) => setSheet({ type: 'order', order })}
        onOpenTab={goTab} onFocusSettlement={focusSettlement} onAddSettlement={() => setSheet({ type: 'settlement' })} />
    );
  } else if (tab === 'orders') {
    content = (
      <Orders periodOrders={periodOrders} onAddOrder={() => setSheet({ type: 'order' })}
        onEditOrder={(order) => setSheet({ type: 'order', order })} onDeleteOrder={deleteOrder} onDeleteMany={deleteMany}
        onImport={() => setSheet({ type: 'import' })} onExport={exportOrders} />
    );
  } else if (tab === 'motorcycle') {
    content = (
      <Motorcycle periodExpenses={periodExpenses} allExpenses={ledger.expenses} onAdd={() => setSheet({ type: 'expense' })}
        onEdit={(expense) => setSheet({ type: 'expense', expense })} onDelete={deleteExpense} onExport={exportExpenses} />
    );
  } else {
    content = (
      <Accounts stats={stats} rec={rec} partial={partial} periodSettlements={periodSettlements} settlements={ledger.settlements} daily={daily}
        onAddSettlement={() => setSheet({ type: 'settlement' })} onEditSettlement={(settlement) => setSheet({ type: 'settlement', settlement })}
        onDeleteSettlement={deleteSettlement} onFocusSettlement={focusSettlement} onExport={exportAccounts}
        onCopySummary={copySummary} onShareSummary={shareSummary} onPrint={printPage} onOpenSettings={() => setSheet({ type: 'settings' })} />
    );
  }

  return (
    <SettingsContext.Provider value={{ settings, update, reset, sync }}>
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo" aria-hidden="true">CL</span>
          <div><strong>حساب پیک</strong><small>Courier Ledger</small></div>
        </div>
        <div className="top-actions">
          <button type="button" className={`icon-btn ${ledger.refreshing ? 'spin' : ''}`} aria-label="به‌روزرسانی اطلاعات" onClick={ledger.reload} disabled={ledger.refreshing}>
            <Icon name="refresh" />
          </button>
          <button type="button" className="icon-btn" aria-label={theme === 'dark' ? 'تم روشن' : 'تم تاریک'} onClick={toggleTheme}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          <Menu align="end"
            trigger={({ open, toggle }) => (
              <button type="button" className="icon-btn" aria-haspopup="menu" aria-expanded={open} aria-label="حساب کاربری" onClick={toggle}><Icon name="user" /></button>
            )}
            items={[{ text: user.email }, { separator: true }, { label: 'تنظیمات', icon: 'settings', onClick: () => setSheet({ type: 'settings' }) }, { label: 'خروج از حساب', icon: 'logout', onClick: onSignOut }]} />
        </div>
      </header>

      <nav className="nav" aria-label="بخش‌های برنامه">
        {TABS.map((t) => (
          <button key={t.id} type="button" className={`nav-item ${tab === t.id ? 'active' : ''}`} aria-current={tab === t.id ? 'page' : undefined} onClick={() => goTab(t.id)}>
            <span className="nav-pill"><Icon name={t.icon} size={22} /></span><span className="nav-label">{t.label}</span>
          </button>
        ))}
      </nav>

      <main className="page" id="main">
        <div className="page-head">
          <h1>{current.title}</h1>
          <button type="button" className="btn btn-primary desktop-only" onClick={openPrimary}><Icon name="plus" size={18} /> {primary.label}</button>
        </div>
        <div className="print-only print-head"><strong>{current.title}</strong> — {periodLabel(range.from, range.to)}</div>

        {ledger.loadError && ledger.status === 'ready' && (
          <div className="alert alert-warn" role="alert">
            <span>{ledger.loadError} اطلاعات نمایش‌داده‌شده ممکن است تازه نباشد.</span>
            <button type="button" className="text-btn" onClick={ledger.reload}>تلاش دوباره</button>
          </div>
        )}

        {!online && (
          <div className="offline-bar" role="status"><Icon name="wifiOff" size={16} /> اینترنت قطع است؛ تغییرات تا وصل‌شدن ذخیره نمی‌شوند.</div>
        )}
        <PeriodBar from={period.from} to={period.to} onChange={(from, to) => setPeriod({ from, to })} />
        <div className="tab-view" key={tab}>{content}</div>
      </main>

      <footer className="app-foot">Courier Ledger · نسخه {APP_VERSION} · اطلاعات حساب شخصی تو</footer>

      {ledger.status !== 'loading' && !sheet && (
        <button type="button" className={`fab ${fabCompact ? 'compact' : ''}`} onClick={openPrimary} aria-label={primary.label}><Icon name="plus" size={24} /><span>{primary.label}</span></button>
      )}

      {sheet?.type === 'order' && (
        <OrderSheet key={sheet.order?.id || 'new'} order={sheet.order} busy={busy} onSave={saveOrder} onClose={() => setSheet(null)} />
      )}
      {sheet?.type === 'expense' && (
        <ExpenseSheet key={sheet.expense?.id || 'new'} expense={sheet.expense} busy={busy} onSave={saveExpense} onClose={() => setSheet(null)} />
      )}
      {sheet?.type === 'settlement' && (
        <SettlementSheet key={sheet.settlement?.id || 'new'} settlement={sheet.settlement} defaultRange={defaultSettlementRange} busy={busy}
          onSave={saveSettlement} onClose={() => setSheet(null)} />
      )}
      {sheet?.type === 'import' && (
        <ImportSheet existingNumbers={existingNumbers} busy={busy} onImport={importOrders} onClose={() => setSheet(null)} />
      )}

      {sheet?.type === 'settings' && (
        <SettingsSheet settings={settings} update={update} onReset={resetSettings} sync={sync} user={user}
          onChangePassword={changePassword} onSignOut={onSignOut} onClose={() => setSheet(null)} />
      )}

      {confirmState && <ConfirmDialog {...confirmState} onConfirm={() => settleConfirm(true)} onCancel={() => settleConfirm(false)} />}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
    </SettingsContext.Provider>
  );
}
