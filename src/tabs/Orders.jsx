import { useEffect, useMemo, useState } from 'react';
import { computeStats } from '../lib/calc';
import { money, normalizeDigits, STATUS_LABELS } from '../lib/format';
import { jalaliDate, weekdayName } from '../lib/jalali';
import { Empty, Icon, Menu, Num } from '../components/ui';
import { OrderCard } from '../components/OrderCard';

const PAGE = 60;

/** جستجو: شماره، یادداشت، وضعیت (فارسی)، تاریخ شمسی و مبلغ کرایه */
function matches(order, query) {
  const q = normalizeDigits(query).trim().toLowerCase();
  if (!q) return true;
  const haystack = [
    order.order_number, order.notes, STATUS_LABELS[order.status], jalaliDate(order.order_date), order.order_date, order.fare,
  ].join(' ').toLowerCase();
  return q.split(/\s+/).every((word) => haystack.includes(word));
}

export default function Orders({
  periodOrders, onAddOrder, onEditOrder, onDeleteOrder, onDeleteMany, onImport, onExport,
}) {
  const [search, setSearch] = useState('');
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [visible, setVisible] = useState(PAGE);

  const filtered = useMemo(() => periodOrders.filter((o) => matches(o, search)), [periodOrders, search]);

  // اصلاح باگ خطرناک قدیمی: انتخاب‌های خارج از فهرست فعلی هم حذف می‌شدند.
  // حالا انتخاب همیشه به همین فهرستِ دیده‌شده محدود است.
  useEffect(() => {
    const ids = new Set(filtered.map((o) => o.id));
    setSelected((prev) => {
      const next = new Set([...prev].filter((id) => ids.has(id)));
      return next.size === prev.size ? prev : next;
    });
    setVisible(PAGE);
  }, [filtered]);

  const shown = filtered.slice(0, visible);
  const groups = useMemo(() => {
    const map = new Map();
    for (const order of shown) {
      if (!map.has(order.order_date)) map.set(order.order_date, []);
      map.get(order.order_date).push(order);
    }
    return [...map.entries()];
  }, [shown]);

  const toggle = (id) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const exitSelect = () => { setSelectMode(false); setSelected(new Set()); };
  const allSelected = filtered.length > 0 && selected.size === filtered.length;

  return (
    <div className="stack">
      <div className="toolbar">
        <label className="search">
          <Icon name="search" size={18} />
          <input type="search" value={search} placeholder="جستجو: شماره، آدرس، تاریخ، وضعیت…" onChange={(e) => setSearch(e.target.value)} />
        </label>
        <div className="toolbar-actions">
          <button type="button" className="btn btn-soft" onClick={onImport}><Icon name="upload" size={18} /> ورود از لاگ</button>
          <button type="button" className={`btn ${selectMode ? 'btn-primary' : 'btn-ghost'}`} onClick={() => (selectMode ? exitSelect() : setSelectMode(true))}>
            <Icon name="select" size={18} /> {selectMode ? 'پایان انتخاب' : 'انتخاب'}
          </button>
          <Menu icon="download" label="خروجی" items={[
            { label: 'CSV همین فهرست', icon: 'download', onClick: () => onExport(filtered, 'filtered') },
            { label: 'CSV همهٔ سفارش‌ها', icon: 'download', onClick: () => onExport(null, 'all') },
          ]} />
        </div>
      </div>

      {selectMode && (
        <div className="bulkbar" role="region" aria-label="عملیات گروهی">
          <label className="check-all">
            <input type="checkbox" className="check" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(filtered.map((o) => o.id)))} />
            همهٔ {filtered.length} سفارش این فهرست
          </label>
          <button type="button" className="btn btn-danger" disabled={!selected.size} onClick={() => onDeleteMany([...selected], exitSelect)}>
            <Icon name="trash" size={18} /> حذف {selected.size ? `(${selected.size})` : ''}
          </button>
        </div>
      )}

      {filtered.length === 0 ? (
        <Empty icon="orders" title={search ? 'سفارشی با این جستجو پیدا نشد' : 'در این بازه سفارشی ثبت نشده'}
          text={search ? 'عبارت دیگری امتحان کن.' : 'بازهٔ دیگری را انتخاب کن یا سفارش جدید ثبت کن.'}
          action={!search && <button type="button" className="btn btn-primary" onClick={onAddOrder}>ثبت سفارش</button>} />
      ) : (
        groups.map(([date, orders]) => {
          const dayStats = computeStats(filtered.filter((o) => o.order_date === date));
          return (
            <section key={date} className="day-group">
              <header className="day-head">
                <h3>{weekdayName(date)} <Num>{jalaliDate(date)}</Num></h3>
                <span className="muted">{dayStats.count} سفارش · کرایه <Num>{money(dayStats.fare)}</Num></span>
              </header>
              <div className="cards">
                {orders.map((o) => (
                  <OrderCard key={o.id} order={o} selectMode={selectMode} selected={selected.has(o.id)}
                    onToggle={toggle} onEdit={onEditOrder} onDelete={onDeleteOrder} />
                ))}
              </div>
            </section>
          );
        })
      )}

      {filtered.length > shown.length && (
        <button type="button" className="btn btn-ghost" onClick={() => setVisible((v) => v + PAGE)}>
          نمایش بیشتر ({filtered.length - shown.length} سفارش دیگر)
        </button>
      )}
    </div>
  );
}
