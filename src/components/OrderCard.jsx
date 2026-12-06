import { money, STATUS_LABELS } from '../lib/format';
import { Icon, Num, StatusBadge } from './ui';

const timeOf = (order) => (order.order_time ? order.order_time.slice(0, 5) : '');

/** کارت سفارش: به‌جای جدول افقیِ ۷ ستونه که روی موبایل بریده می‌شد. */
export function OrderCard({ order, selectMode, selected, onToggle, onEdit, onDelete }) {
  const parts = [
    ['فاکتور', order.invoice_amount],
    ['نقدی', order.cash_received],
    ['کارت‌به‌کارت', order.card_transfer],
    ['پوز', order.office_pos],
    ['خرید شخصی', order.personal_purchase],
  ].filter(([, value]) => Number(value) > 0);

  return (
    <article className={`order-card st-${order.status} ${selected ? 'selected' : ''}`}>
      {selectMode && (
        <input type="checkbox" className="check" checked={selected} aria-label={`انتخاب سفارش ${order.order_number}`} onChange={() => onToggle(order.id)} />
      )}
      <button type="button" className="oc-main" onClick={() => (selectMode ? onToggle(order.id) : onEdit(order))}>
        <span className="oc-top">
          <b className="oc-number">#{order.order_number}</b>
          {timeOf(order) && <span className="muted">{timeOf(order)}</span>}
          <StatusBadge status={order.status}>{STATUS_LABELS[order.status] || order.status}</StatusBadge>
        </span>
        <span className="oc-fare"><Num>{money(order.fare)}</Num><small>تومان کرایه</small></span>
        {parts.length > 0 && (
          <span className="oc-parts">
            {parts.map(([label, value]) => <span key={label} className="part">{label} <Num>{money(value)}</Num></span>)}
          </span>
        )}
        {order.notes && <span className="oc-notes">{order.notes}</span>}
      </button>
      {!selectMode && (
        <div className="oc-actions">
          <button type="button" className="icon-btn" aria-label={`ویرایش سفارش ${order.order_number}`} onClick={() => onEdit(order)}><Icon name="edit" size={18} /></button>
          <button type="button" className="icon-btn danger-text" aria-label={`حذف سفارش ${order.order_number}`} onClick={() => onDelete(order)}><Icon name="trash" size={18} /></button>
        </div>
      )}
    </article>
  );
}

/** ردیف فشرده برای «آخرین سفارش‌ها» در داشبورد */
export function OrderRow({ order, onOpen }) {
  return (
    <button type="button" className={`order-row st-${order.status}`} onClick={() => onOpen(order)}>
      <span className="or-id"><b>#{order.order_number}</b><span className="muted">{timeOf(order)}</span></span>
      <StatusBadge status={order.status}>{STATUS_LABELS[order.status] || order.status}</StatusBadge>
      <span className="or-fare"><Num>{money(order.fare)}</Num></span>
    </button>
  );
}
