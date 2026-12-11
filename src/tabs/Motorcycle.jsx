import { useMemo, useState } from 'react';
import { EXPENSE_CATEGORIES, money } from '../lib/format';
import { number } from '../lib/calc';
import { jalaliDate } from '../lib/jalali';
import { useSettings } from '../lib/settings';
import { Empty, Icon, Menu, Num, ShowMore, Stat } from '../components/ui';

export default function Motorcycle({ periodExpenses, allExpenses, onAdd, onEdit, onDelete, onExport }) {
  const total = useMemo(() => periodExpenses.reduce((sum, e) => sum + number(e.amount), 0), [periodExpenses]);
  const byCategory = useMemo(() => {
    const map = new Map();
    for (const e of periodExpenses) map.set(e.category, (map.get(e.category) || 0) + number(e.amount));
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [periodExpenses]);
  const max = byCategory[0]?.[1] || 1;
  const [showAll, setShowAll] = useState(false);
  const { settings } = useSettings();
  const LIMIT = settings.limitExpenses;
  const shown = showAll ? periodExpenses : periodExpenses.slice(0, LIMIT);

  return (
    <div className="stack">
      <section className="stats">
        <Stat label="هزینهٔ موتور در بازه" value={money(total)} tone="accent" />
        <Stat label="تعداد هزینه" value={periodExpenses.length} unit="مورد" />
      </section>
      <p className="note">هزینه‌های موتور جدا از درآمد و تطبیق دفتر نگهداری می‌شوند و در هیچ محاسبهٔ کرایه یا تسویه وارد نمی‌شوند.</p>

      {byCategory.length > 0 && (
        <section className="card">
          <header className="card-head"><h2>به تفکیک دسته</h2></header>
          <ul className="bars">
            {byCategory.map(([category, amount]) => (
              <li key={category}>
                <div className="bar-top"><span>{EXPENSE_CATEGORIES[category] || category}</span><span><Num>{money(amount)}</Num> <small className="muted">({Math.round((amount / (total || 1)) * 100)}٪)</small></span></div>
                <div className="bar"><span style={{ width: `${Math.max(4, (amount / max) * 100)}%` }} /></div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <header className="card-head">
          <h2>هزینه‌های این بازه</h2>
          <Menu icon="download" label="خروجی" items={[
            { label: 'CSV این بازه', icon: 'download', onClick: () => onExport(periodExpenses, 'period') },
            { label: 'CSV همهٔ هزینه‌ها', icon: 'download', onClick: () => onExport(allExpenses, 'all') },
          ]} />
        </header>
        {periodExpenses.length === 0 ? (
          <Empty icon="motorcycle" title="در این بازه هزینه‌ای ثبت نشده"
            action={<button type="button" className="btn btn-primary" onClick={onAdd}>ثبت هزینه</button>} />
        ) : (
          <ul className="list">
            {shown.map((e) => (
              <li key={e.id} className="list-item">
                <button type="button" className="li-main" onClick={() => onEdit(e)}>
                  <span className="li-title">{EXPENSE_CATEGORIES[e.category] || e.category}{e.description ? ` · ${e.description}` : ''}</span>
                  <span className="muted">{jalaliDate(e.expense_date)}</span>
                </button>
                <strong className="li-amount"><Num>{money(e.amount)}</Num></strong>
                <button type="button" className="icon-btn danger-text" aria-label="حذف هزینه" onClick={() => onDelete(e)}><Icon name="trash" size={18} /></button>
              </li>
            ))}
          </ul>
        )}
        <ShowMore total={periodExpenses.length} limit={LIMIT} expanded={showAll} onToggle={() => setShowAll((v) => !v)} />
      </section>
    </div>
  );
}
