import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';

const money = (value) => new Intl.NumberFormat('fa-IR').format(Math.round(Number(value) || 0));
const today = () => new Date().toISOString().slice(0, 10);
const monthStart = () => `${today().slice(0, 7)}-01`;
const number = (value) => Math.max(0, Number(value) || 0);

const emptyOrder = () => ({
  order_number: '', order_date: today(), order_time: new Date().toTimeString().slice(0, 5),
  fare: '', invoice_amount: '', cash_received: '', card_transfer: '', office_pos: '',
  personal_purchase: '', customer_change: '', other_expense: '', status: 'settled', notes: ''
});
const expenseCategories = { fuel: 'بنزین', oil: 'روغن', repair: 'تعمیرات', parts: 'قطعات', other: 'سایر' };
const emptyExpense = () => ({ expense_date: today(), category: 'fuel', amount: '', odometer_km: '', next_service_km: '', description: '' });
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

export default function Dashboard({ user, onSignOut }) {
  const [tab, setTab] = useState('overview');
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

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (fromDate && order.order_date < fromDate) return false;
      if (toDate && order.order_date > toDate) return false;
      return !query || [order.order_number, order.notes, order.status].some((v) => String(v ?? '').toLowerCase().includes(query));
    });
  }, [orders, search, fromDate, toDate]);
  const periodExpenses = useMemo(() => expenses.filter((e) => (!fromDate || e.expense_date >= fromDate) && (!toDate || e.expense_date <= toDate)), [expenses, fromDate, toDate]);
  const stats = useMemo(() => {
    const active = filteredOrders.filter((o) => o.status !== 'cancelled');
    const sum = (key) => active.reduce((total, o) => total + number(o[key]), 0);
    const fare = sum('fare');
    const motorcycleCosts = periodExpenses.reduce((total, e) => total + number(e.amount), 0);
    return { count: active.length, invoices: sum('invoice_amount'), fare, commission: fare * .2, cash: sum('cash_received'), card: sum('card_transfer'), pos: sum('office_pos'), motorcycleCosts, estimatedNet: fare - fare * .2 - motorcycleCosts };
  }, [filteredOrders, periodExpenses]);

  function resetOrderForm() { setOrderForm(emptyOrder()); setEditingOrder(null); setShowOrderForm(false); }
  function startEditOrder(order) {
    setEditingOrder(order.id);
    setOrderForm({ ...emptyOrder(), ...order, fare: String(order.fare ?? ''), invoice_amount: String(order.invoice_amount ?? ''), cash_received: String(order.cash_received ?? ''), card_transfer: String(order.card_transfer ?? ''), office_pos: String(order.office_pos ?? ''), personal_purchase: String(order.personal_purchase ?? ''), customer_change: String(order.customer_change ?? ''), other_expense: String(order.other_expense ?? '') });
    setShowOrderForm(true); setTab('orders'); window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function saveOrder(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const payload = { user_id: user.id, order_number: orderForm.order_number.trim(), order_date: orderForm.order_date, order_time: orderForm.order_time || null, fare: number(orderForm.fare), invoice_amount: number(orderForm.invoice_amount), cash_received: number(orderForm.cash_received), card_transfer: number(orderForm.card_transfer), office_pos: number(orderForm.office_pos), personal_purchase: number(orderForm.personal_purchase), customer_change: number(orderForm.customer_change), other_expense: number(orderForm.other_expense), status: orderForm.status, notes: orderForm.notes.trim() };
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
    setEditingExpense(expense.id); setExpenseForm({ ...emptyExpense(), ...expense, amount: String(expense.amount ?? ''), odometer_km: String(expense.odometer_km ?? ''), next_service_km: String(expense.next_service_km ?? '') });
    setShowExpenseForm(true); setTab('motorcycle'); window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function saveExpense(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const payload = { user_id: user.id, expense_date: expenseForm.expense_date, category: expenseForm.category, amount: number(expenseForm.amount), odometer_km: expenseForm.odometer_km ? Number(expenseForm.odometer_km) : null, next_service_km: expenseForm.next_service_km ? Number(expenseForm.next_service_km) : null, description: expenseForm.description.trim() };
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
    csvDownload('courier-orders.csv', [['شماره سفارش','تاریخ','ساعت','کرایه','فاکتور','نقد دریافتی','کارت به کارت','پوز دفتر','خرید شخصی','پول خرد مشتری','هزینه دیگر','وضعیت','یادداشت'], ...orders.map((o) => [o.order_number,o.order_date,o.order_time,o.fare,o.invoice_amount,o.cash_received,o.card_transfer,o.office_pos,o.personal_purchase,o.customer_change,o.other_expense,o.status,o.notes])]);
  }
  function exportExpenses() {
    csvDownload('motorcycle-expenses.csv', [['تاریخ','دسته','مبلغ','کیلومتر','کیلومتر سرویس بعدی','شرح'], ...expenses.map((e) => [e.expense_date,expenseCategories[e.category] || e.category,e.amount,e.odometer_km,e.next_service_km,e.description])]);
  }

  const latestOdometer = expenses.filter((e) => e.odometer_km != null).reduce((max, e) => Math.max(max, Number(e.odometer_km)), 0);
  const serviceEntries = expenses.filter((e) => e.next_service_km != null);
  const upcomingService = serviceEntries.filter((e) => Number(e.next_service_km) >= latestOdometer).sort((a,b) => Number(a.next_service_km)-Number(b.next_service_km))[0] || [...serviceEntries].sort((a,b) => Number(b.next_service_km)-Number(a.next_service_km))[0] || null;
  const nav = [
    ['overview', 'داشبورد', 'overview'], ['orders', 'سفارش‌ها', 'orders'],
    ['motorcycle', 'موتور', 'motorcycle'], ['accounts', 'حساب‌وکتاب', 'accounts']
  ];

  return (
    <main className="dashboard">
      <header className="topbar">
        <div className="brand"><div className="brand-mark">CL</div><div><strong>Courier Ledger</strong><small>دفتر حساب پیک موتوری</small></div></div>
        <div className="user-tools"><span className="user-email">{user.email}</span><button className="ghost-button" onClick={onSignOut}>خروج</button></div>
      </header>
      <nav className="tabbar" aria-label="بخش‌های برنامه">
        {nav.map(([id, label, icon]) => <button key={id} className={`tab-button ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}><Icon name={icon}/>{label}</button>)}
      </nav>

      <section className="page-content" key={tab}>
        <div className="page-heading">
          <div><p className="eyebrow">COURIER WORKSPACE</p><h1>{nav.find(([id]) => id === tab)?.[1]}</h1><p className="muted">اطلاعات مالی و کاری خودت رو مدیریت کن.</p></div>
          <button className="ghost-button refresh-button" onClick={loadData}><Icon name="refresh"/> تازه‌سازی</button>
        </div>
        {error && <div className="alert error" role="alert">{error}</div>}
        {notice && <div className="alert success" role="status">{notice}</div>}
        {loading && <div className="panel loading-panel"><span className="loading-dot"/>در حال دریافت اطلاعات...</div>}

        {!loading && tab === 'overview' && <>
          <div className="filter-row panel"><label>از تاریخ<input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)}/></label><label>تا تاریخ<input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)}/></label></div>
          <div className="stats-grid">
            <Stat label="تعداد سفارش" value={money(stats.count)} unit="مورد"/><Stat label="مجموع فاکتور مغازه" value={money(stats.invoices)}/><Stat label="مجموع کرایه" value={money(stats.fare)} featured/><Stat label="کمیسیون تخمینی ۲۰٪" value={money(stats.commission)}/><Stat label="دریافتی نقدی" value={money(stats.cash)}/><Stat label="کارت‌به‌کارت" value={money(stats.card)}/><Stat label="پوز دفتر" value={money(stats.pos)}/><Stat label="هزینه‌های موتور" value={money(stats.motorcycleCosts)}/><Stat label="خالص تخمینی" value={money(stats.estimatedNet)} featured/>
          </div>
          <p className="muted footnote">مبالغ بر اساس تومان هستند. خالص تخمینی = کرایه − کمیسیون تخمینی − هزینه‌های موتور؛ این عدد سود قطعی یا مبلغ تسویه دفتر نیست.</p>
          <section className="panel"><div className="section-heading"><h2>آخرین سفارش‌ها</h2><button className="primary-button small" onClick={() => { resetOrderForm(); setShowOrderForm(true); setTab('orders'); }}><Icon name="plus"/> سفارش جدید</button></div><OrderTable orders={filteredOrders.slice(0,5)} onEdit={startEditOrder} onDelete={deleteOrder}/></section>
        </>}

        {!loading && tab === 'orders' && <>
          <div className="toolbar panel"><input aria-label="جست‌وجوی سفارش" placeholder="جست‌وجوی شماره سفارش یا یادداشت..." value={search} onChange={(e) => setSearch(e.target.value)}/><button className="primary-button" onClick={() => { if (showOrderForm) resetOrderForm(); else { setOrderForm(emptyOrder()); setEditingOrder(null); setShowOrderForm(true); } }}><Icon name={showOrderForm ? 'close' : 'plus'}/>{showOrderForm ? 'بستن فرم' : 'ثبت سفارش'}</button><button className="ghost-button" onClick={exportOrders}><Icon name="download"/> خروجی CSV</button></div>
          <div className="filter-row panel"><label>از تاریخ<input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)}/></label><label>تا تاریخ<input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)}/></label></div>
          <div className={`form-reveal ${showOrderForm ? 'is-open' : ''}`}><form className="panel data-form" onSubmit={saveOrder}>
            <div className="section-heading"><h2>{editingOrder ? 'ویرایش سفارش' : 'سفارش جدید'}</h2><button type="button" className="icon-button" aria-label="بستن فرم" onClick={resetOrderForm}><Icon name="close"/></button></div>
            <div className="form-grid">
              <Field label="شماره سفارش"><input value={orderForm.order_number} onChange={(e) => setOrderForm({...orderForm,order_number:e.target.value})} required/></Field>
              <Field label="تاریخ"><input type="date" value={orderForm.order_date} onChange={(e) => setOrderForm({...orderForm,order_date:e.target.value})} required/></Field>
              <Field label="ساعت"><input type="time" value={orderForm.order_time || ''} onChange={(e) => setOrderForm({...orderForm,order_time:e.target.value})}/></Field>
              <Field label="کرایه پیک" currency><input type="number" min="0" step="1" value={orderForm.fare} onChange={(e) => setOrderForm({...orderForm,fare:e.target.value})} required/></Field>
              <Field label="مبلغ فاکتور مغازه" currency><input type="number" min="0" step="1" value={orderForm.invoice_amount} onChange={(e) => setOrderForm({...orderForm,invoice_amount:e.target.value})}/></Field>
              <Field label="دریافتی نقدی" currency><input type="number" min="0" step="1" value={orderForm.cash_received} onChange={(e) => setOrderForm({...orderForm,cash_received:e.target.value})}/></Field>
              <Field label="کارت‌به‌کارت" currency><input type="number" min="0" step="1" value={orderForm.card_transfer} onChange={(e) => setOrderForm({...orderForm,card_transfer:e.target.value})}/></Field>
              <Field label="پوز دفتر" currency><input type="number" min="0" step="1" value={orderForm.office_pos} onChange={(e) => setOrderForm({...orderForm,office_pos:e.target.value})}/></Field>
              <Field label="خرید شخصی" currency><input type="number" min="0" step="1" value={orderForm.personal_purchase} onChange={(e) => setOrderForm({...orderForm,personal_purchase:e.target.value})}/></Field>
              <Field label="پول خرد پرداختی به مشتری" currency><input type="number" min="0" step="1" value={orderForm.customer_change} onChange={(e) => setOrderForm({...orderForm,customer_change:e.target.value})}/></Field>
              <Field label="هزینه دیگر" currency><input type="number" min="0" step="1" value={orderForm.other_expense} onChange={(e) => setOrderForm({...orderForm,other_expense:e.target.value})}/></Field>
              <Field label="وضعیت"><select value={orderForm.status} onChange={(e) => setOrderForm({...orderForm,status:e.target.value})}><option value="pending">در انتظار تسویه</option><option value="settled">تسویه‌شده</option><option value="cancelled">لغوشده</option></select></Field>
              <Field label="یادداشت"><input value={orderForm.notes} onChange={(e) => setOrderForm({...orderForm,notes:e.target.value})}/></Field>
            </div>
            <p className="muted footnote">مبالغ دریافتی را مطابق روش پرداخت وارد کن. پوز دفتر ممکن است شامل فاکتور و کرایه باهم باشد.</p>
            <div className="form-actions"><button className="primary-button" disabled={busy}>{busy ? 'در حال ذخیره...' : 'ذخیره سفارش'}</button><button type="button" className="ghost-button" onClick={resetOrderForm}>لغو و بستن</button></div>
          </form></div>
          <section className="panel"><div className="section-heading"><h2>فهرست سفارش‌ها</h2><span className="muted">{money(filteredOrders.length)} مورد</span></div><OrderTable orders={filteredOrders} onEdit={startEditOrder} onDelete={deleteOrder}/></section>
        </>}

        {!loading && tab === 'motorcycle' && <>
          <div className="stats-grid"><Stat label="هزینه موتور در بازه" value={money(stats.motorcycleCosts)} featured/><Stat label="آخرین کیلومتر ثبت‌شده" value={latestOdometer ? money(latestOdometer) : 'ثبت نشده'} unit="کیلومتر"/><Stat label="سرویس بعدی" value={upcomingService ? money(upcomingService.next_service_km) : 'ثبت نشده'} unit="کیلومتر"/></div>
          {upcomingService && latestOdometer > 0 && <div className="alert">{latestOdometer >= Number(upcomingService.next_service_km) ? 'زمان سرویس ثبت‌شده رسیده یا از آن گذشته است.' : `تا سرویس بعدی حدود ${money(Number(upcomingService.next_service_km)-latestOdometer)} کیلومتر باقی مانده است.`}</div>}
          <div className="toolbar panel"><button className="primary-button" onClick={() => { if (showExpenseForm) resetExpenseForm(); else { setExpenseForm(emptyExpense()); setEditingExpense(null); setShowExpenseForm(true); } }}><Icon name={showExpenseForm ? 'close' : 'plus'}/>{showExpenseForm ? 'بستن فرم' : 'ثبت هزینه موتور'}</button><button className="ghost-button" onClick={exportExpenses}><Icon name="download"/> خروجی CSV</button></div>
          <div className={`form-reveal ${showExpenseForm ? 'is-open' : ''}`}><form className="panel data-form" onSubmit={saveExpense}>
            <div className="section-heading"><h2>{editingExpense ? 'ویرایش هزینه' : 'هزینه جدید'}</h2><button type="button" className="icon-button" aria-label="بستن فرم" onClick={resetExpenseForm}><Icon name="close"/></button></div>
            <div className="form-grid"><Field label="تاریخ"><input type="date" value={expenseForm.expense_date} onChange={(e) => setExpenseForm({...expenseForm,expense_date:e.target.value})} required/></Field><Field label="دسته‌بندی"><select value={expenseForm.category} onChange={(e) => setExpenseForm({...expenseForm,category:e.target.value})}>{Object.entries(expenseCategories).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></Field><Field label="مبلغ" currency><input type="number" min="0" step="1" value={expenseForm.amount} onChange={(e) => setExpenseForm({...expenseForm,amount:e.target.value})} required/></Field><Field label="کیلومتر فعلی (اختیاری)"><input type="number" min="0" value={expenseForm.odometer_km} onChange={(e) => setExpenseForm({...expenseForm,odometer_km:e.target.value})}/></Field><Field label="کیلومتر سرویس بعدی (اختیاری)"><input type="number" min="0" value={expenseForm.next_service_km} onChange={(e) => setExpenseForm({...expenseForm,next_service_km:e.target.value})}/></Field><Field label="شرح هزینه"><input value={expenseForm.description} onChange={(e) => setExpenseForm({...expenseForm,description:e.target.value})} placeholder="مثلاً روغن موتور"/></Field></div>
            <div className="form-actions"><button className="primary-button" disabled={busy}>{busy ? 'در حال ذخیره...' : 'ذخیره هزینه'}</button><button type="button" className="ghost-button" onClick={resetExpenseForm}>لغو و بستن</button></div>
          </form></div>
          <section className="panel"><h2>سوابق هزینه موتور</h2>{expenses.length === 0 ? <Empty text="هنوز هزینه‌ای ثبت نشده."/> : <div className="table-wrap"><table><thead><tr><th>تاریخ</th><th>دسته</th><th>مبلغ</th><th>کیلومتر</th><th>شرح</th><th>عملیات</th></tr></thead><tbody>{expenses.map((e) => <tr key={e.id}><td>{e.expense_date}</td><td>{expenseCategories[e.category] || e.category}</td><td>{money(e.amount)}</td><td>{e.odometer_km == null ? '—' : money(e.odometer_km)}</td><td>{e.description || '—'}</td><td><div className="row-actions"><button className="text-button" onClick={() => startEditExpense(e)}><Icon name="edit"/> ویرایش</button><button className="text-button danger-text" onClick={() => deleteExpense(e)}><Icon name="trash"/> حذف</button></div></td></tr>)}</tbody></table></div>}</section>
        </>}

        {!loading && tab === 'accounts' && <>
          <div className="toolbar panel"><div><h2>تسویه‌ها و گزارش مالی</h2><p className="muted">سوابق تسویه با دفتر و جمع‌بندی عملکردت</p></div><button className="primary-button" onClick={() => { if (showSettlementForm) { setSettlementForm(emptySettlement()); setShowSettlementForm(false); } else { setSettlementForm(emptySettlement()); setShowSettlementForm(true); } }}><Icon name={showSettlementForm ? 'close' : 'plus'}/>{showSettlementForm ? 'بستن فرم' : 'ثبت تسویه'}</button></div>
          <div className={`form-reveal ${showSettlementForm ? 'is-open' : ''}`}><form className="panel data-form" onSubmit={saveSettlement}>
            <div className="section-heading"><h2>ثبت تسویه با دفتر</h2><button type="button" className="icon-button" aria-label="بستن فرم" onClick={() => { setSettlementForm(emptySettlement()); setShowSettlementForm(false); }}><Icon name="close"/></button></div>
            <div className="form-grid"><Field label="شروع دوره"><input type="date" required value={settlementForm.period_start} onChange={(e) => setSettlementForm({...settlementForm,period_start:e.target.value})}/></Field><Field label="پایان دوره"><input type="date" required value={settlementForm.period_end} onChange={(e) => setSettlementForm({...settlementForm,period_end:e.target.value})}/></Field><Field label="واریزی دفتر به تو" currency><input type="number" min="0" required value={settlementForm.office_transfer_received} onChange={(e) => setSettlementForm({...settlementForm,office_transfer_received:e.target.value})}/></Field><Field label="پول نقد تحویل‌داده‌شده به دفتر" currency><input type="number" min="0" required value={settlementForm.cash_handed_over} onChange={(e) => setSettlementForm({...settlementForm,cash_handed_over:e.target.value})}/></Field><Field label="کمیسیون پرداخت‌شده" currency><input type="number" min="0" required value={settlementForm.commission_paid} onChange={(e) => setSettlementForm({...settlementForm,commission_paid:e.target.value})}/></Field><Field label="یادداشت"><input value={settlementForm.notes} onChange={(e) => setSettlementForm({...settlementForm,notes:e.target.value})}/></Field></div>
            <div className="form-actions"><button className="primary-button" disabled={busy}>{busy ? 'در حال ذخیره...' : 'ثبت تسویه'}</button><button type="button" className="ghost-button" onClick={() => { setSettlementForm(emptySettlement()); setShowSettlementForm(false); }}>لغو و بستن</button></div>
          </form></div>
          <section className="panel"><h2>گزارش بازه انتخاب‌شده</h2><div className="filter-row report-filters"><label>از تاریخ<input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)}/></label><label>تا تاریخ<input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)}/></label></div><div className="stats-grid"><Stat label="تعداد سفارش" value={money(stats.count)} unit="مورد"/><Stat label="فاکتورها" value={money(stats.invoices)}/><Stat label="کرایه" value={money(stats.fare)} featured/><Stat label="کمیسیون تخمینی" value={money(stats.commission)}/><Stat label="هزینه موتور" value={money(stats.motorcycleCosts)}/><Stat label="خالص تخمینی" value={money(stats.estimatedNet)} featured/></div><div className="toolbar export-toolbar"><button className="primary-button" onClick={exportOrders}><Icon name="download"/> دریافت سفارش‌ها CSV</button><button className="ghost-button" onClick={exportExpenses}><Icon name="download"/> دریافت هزینه‌ها CSV</button></div></section>
          <section className="panel"><h2>تفکیک هزینه‌های موتور</h2>{Object.entries(expenseCategories).map(([key,label]) => { const total = periodExpenses.filter((e) => e.category === key).reduce((sum,e) => sum + number(e.amount),0); return <div className="report-line" key={key}><span>{label}</span><strong>{money(total)} تومان</strong></div>; })}</section>
          <section className="panel"><h2>تاریخچه تسویه‌ها</h2>{settlements.length === 0 ? <Empty text="هنوز تسویه‌ای ثبت نشده."/> : <div className="table-wrap"><table><thead><tr><th>شروع</th><th>پایان</th><th>واریزی دفتر</th><th>نقد تحویلی</th><th>کمیسیون پرداختی</th><th>یادداشت</th></tr></thead><tbody>{settlements.map((s) => <tr key={s.id}><td>{s.period_start}</td><td>{s.period_end}</td><td>{money(s.office_transfer_received)}</td><td>{money(s.cash_handed_over)}</td><td>{money(s.commission_paid)}</td><td>{s.notes || '—'}</td></tr>)}</tbody></table></div>}<p className="muted footnote">مبلغ تسویه دفتر از روی پوز و فاکتور حدس زده نمی‌شود؛ ارقام واقعی تسویه را وارد کن.</p></section>
        </>}
      </section>
      <footer className="app-footer">Courier Ledger · اطلاعات حساب شخصی تو</footer>
    </main>
  );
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
  return <div className="table-wrap"><table><thead><tr><th>شماره</th><th>تاریخ</th><th>کرایه</th><th>فاکتور</th><th>وضعیت</th><th>عملیات</th></tr></thead><tbody>{orders.map((o) => <tr key={o.id}><td>{o.order_number || '—'}</td><td>{o.order_date}</td><td>{money(o.fare)}</td><td>{money(o.invoice_amount)}</td><td><span className={`status status-${o.status}`}>{{ pending: 'در انتظار', settled: 'تسویه‌شده', cancelled: 'لغوشده' }[o.status] || o.status}</span></td><td><div className="row-actions"><button className="text-button" onClick={() => onEdit(o)}><Icon name="edit"/> ویرایش</button><button className="text-button danger-text" onClick={() => onDelete(o)}><Icon name="trash"/> حذف</button></div></td></tr>)}</tbody></table></div>;
}
