import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { digitsOnly, formatTimeTyping, groupDigits, parseTime } from '../lib/format';
import { haptic } from '../lib/native';
import { useBodyLock, useDismiss } from '../lib/hooks';
import { formatJalaliTyping, jalaliInputToIso, jalaliInputValue, addDays, todayIso } from '../lib/jalali';

/* ───────── آیکن‌ها ───────── */
const ICONS = {
  overview: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  orders: <><path d="M8 4h8l3 3v13H5V4h3Z" /><path d="M8 10h8M8 14h8M8 18h5" /><path d="M15 4v4h4" /></>,
  motorcycle: <><circle cx="6" cy="17" r="3" /><circle cx="18" cy="17" r="3" /><path d="m6 17 4-7h4l4 7M10 10l-2-3H5M14 10l2-3h3M10 10l-1 7" /></>,
  accounts: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h4M16 15h1" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  refresh: <><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.5 9a7 7 0 0 1 11.7-2L20 12M4 12l2.8 5a7 7 0 0 0 11.7-2" /></>,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  download: <><path d="M12 3v12m-5-5 5 5 5-5" /><path d="M5 17v4h14v-4" /></>,
  upload: <><path d="M12 16V4m-5 5 5-5 5 5" /><path d="M5 17v4h14v-4" /></>,
  edit: <><path d="m4 16-.8 4.8L8 20l11-11-4-4L4 16Z" /><path d="m13.5 6.5 4 4" /></>,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  check: <path d="m5 12 5 5L20 7" />,
  alert: <><path d="M12 3 2 20h20L12 3Z" /><path d="M12 10v4M12 17.5h.01" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  moon: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" /></>,
  logout: <path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" />,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  copy: <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></>,
  share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4" /></>,
  select: <path d="m4 7 2 2 3-3M4 17l2 2 3-3M13 7h7M13 17h7" />,
  printer: <><path d="M7 9V3h10v6M7 17H4v-7h16v7h-3" /><rect x="7" y="14" width="10" height="7" /></>,
  chevron: <path d="m15 6-6 6 6 6" />,
  eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /><path d="m3 3 18 18" /></>,
  wifiOff: <><path d="M2 8.8a15 15 0 0 1 4-2.3M22 8.8a15 15 0 0 0-10-3.3M5 12.9a10 10 0 0 1 5.2-2.7M19 12.9a10 10 0 0 0-2.4-1.9M8.5 16.4a5 5 0 0 1 7 0M12 20h.01" /><path d="m3 3 18 18" /></>,
  settings: <><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" /><circle cx="15" cy="6" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="17" cy="18" r="2" /></>,
  scale: <path d="M12 3v18M5 7h14M5 7l-3 7a3.5 3.5 0 0 0 6 0L5 7Zm14 0-3 7a3.5 3.5 0 0 0 6 0l-3-7Z" />,
};

export function Icon({ name, size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {ICONS[name] || ICONS.overview}
    </svg>
  );
}

/* ───────── عدد با جهت چپ‌به‌راست (جلوگیری از به‌هم‌ریختگی در متن راست‌به‌چپ) ───────── */
export const Num = ({ children }) => <bdi className="num">{children}</bdi>;

/* ───────── دیالوگ‌ها ───────── */
export function Sheet({ title, onClose, children, footer, wide = false }) {
  const ref = useRef(null);
  useBodyLock(true);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div className="overlay" role="presentation">
      <div className="overlay-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        className={`sheet ${wide ? 'sheet-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
      >
        <div className="sheet-grip" aria-hidden="true" />
        <header className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="بستن" onClick={onClose}><Icon name="close" /></button>
        </header>
        <div className="sheet-body">{children}</div>
        {footer && <footer className="sheet-foot">{footer}</footer>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, text, confirmLabel = 'تأیید', danger = false, onConfirm, onCancel }) {
  useBodyLock(true);
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div className="overlay overlay-center" role="presentation">
      <div className="overlay-backdrop" onClick={onCancel} aria-hidden="true" />
      <div ref={ref} className="dialog" role="alertdialog" aria-modal="true" aria-label={title} tabIndex={-1}
        onKeyDown={(e) => { if (e.key === 'Escape') onCancel(); }}>
        <div className={`dialog-icon ${danger ? 'danger' : ''}`}><Icon name={danger ? 'trash' : 'alert'} size={22} /></div>
        <h2>{title}</h2>
        {text && <p className="muted">{text}</p>}
        <div className="dialog-actions">
          <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm}>{confirmLabel}</button>
          <button type="button" className="btn btn-ghost" onClick={onCancel}>انصراف</button>
        </div>
      </div>
    </div>
  );
}

export function Toast({ toast, onClose }) {
  if (!toast) return null;
  return (
    <div className="toast-wrap">
      <div className={`toast toast-${toast.type}`} role={toast.type === 'error' ? 'alert' : 'status'}>
        <Icon name={toast.type === 'error' ? 'alert' : 'check'} size={18} />
        <span>{toast.text}</span>
        {toast.action && (
          <button type="button" className="toast-action" onClick={() => { toast.action.onClick(); onClose(); }}>
            {toast.action.label}
          </button>
        )}
        <button type="button" className="toast-close" aria-label="بستن پیام" onClick={onClose}><Icon name="close" size={16} /></button>
      </div>
    </div>
  );
}

/* ───────── منوی بازشو ───────── */
export function Menu({ trigger, icon, label, items, align = 'end' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useDismiss(ref, open, () => setOpen(false));
  const visible = items.filter(Boolean);
  return (
    <div className="menu" ref={ref}>
      {trigger ? trigger({ open, toggle: () => setOpen((v) => !v) }) : (
        <button type="button" className="btn btn-ghost" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {icon && <Icon name={icon} size={18} />}{label}
        </button>
      )}
      {open && (
        <div className={`menu-list menu-${align}`} role="menu">
          {visible.map((item, i) => item.separator
            ? <hr key={`s${i}`} />
            : item.text
              ? <p key={`t${i}`} className="menu-text">{item.text}</p>
              : (
                <button key={item.label} type="button" role="menuitem" className={item.danger ? 'danger-text' : ''}
                  onClick={() => { setOpen(false); item.onClick(); }}>
                  {item.icon && <Icon name={item.icon} size={18} />}{item.label}
                </button>
              ))}
        </div>
      )}
    </div>
  );
}

/* ───────── فیلدها ───────── */
export function Field({ label, hint, children, full = false, as = 'label' }) {
  const Tag = as;
  return (
    <Tag className={`field ${full ? 'field-full' : ''}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <small className="field-hint">{hint}</small>}
    </Tag>
  );
}

/** ورودی مبلغ با جداکنندهٔ هزارگان حین تایپ؛ مقدار ذخیره‌شده فقط رقم است. */
export function MoneyInput({ value, onChange, required, placeholder = '0', ...rest }) {
  const ref = useRef(null);
  const caret = useRef(null);
  const display = groupDigits(digitsOnly(value));

  useLayoutEffect(() => {
    if (caret.current !== null && ref.current && document.activeElement === ref.current) {
      ref.current.setSelectionRange(caret.current, caret.current);
    }
    caret.current = null;
  });

  function handle(event) {
    const el = event.target;
    const pos = el.selectionStart ?? el.value.length;
    const before = digitsOnly(el.value.slice(0, pos)).length;
    const digits = digitsOnly(el.value).replace(/^0+(?=\d)/, '');
    const formatted = groupDigits(digits);
    let seen = 0;
    let next = 0;
    while (next < formatted.length && seen < before) { if (/\d/.test(formatted[next])) seen += 1; next += 1; }
    caret.current = next;
    onChange(digits);
  }

  return (
    <div className="money-wrap">
      <input ref={ref} type="text" inputMode="numeric" dir="ltr" autoComplete="off" enterKeyHint="next"
        value={display} onChange={handle} required={required} placeholder={placeholder} {...rest} />
      <span className="money-unit">تومان</span>
    </div>
  );
}

/** تاریخ شمسی: قالب خودکار حین تایپ، اعتبارسنجی لحظه‌ای و دکمه‌های امروز/دیروز. */
export function JalaliDateInput({ value, onChange, required = false, label, quick = false }) {
  const [draft, setDraft] = useState(jalaliInputValue(value));
  const ref = useRef(null);

  // فقط وقتی مقدار بیرونی واقعاً عوض شده متن را بازنویسی می‌کنیم (تا هنگام تایپ پرش نکند).
  useEffect(() => {
    if (jalaliInputToIso(draft) !== value) setDraft(jalaliInputValue(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const invalid = Boolean(draft) && !jalaliInputToIso(draft);
  useEffect(() => {
    ref.current?.setCustomValidity(invalid ? 'تاریخ شمسی معتبر نیست (مثال: 1405/09/14)' : '');
  }, [invalid]);

  function handle(event) {
    const next = formatJalaliTyping(event.target.value);
    setDraft(next);
    const iso = jalaliInputToIso(next);
    if (iso) onChange(iso);
    else if (!next) onChange('');
  }

  return (
    <div className="date-wrap">
      <input ref={ref} type="text" inputMode="numeric" dir="ltr" autoComplete="off" className={`jalali-input ${invalid ? 'is-invalid' : ''}`}
        aria-label={label || 'تاریخ شمسی'} aria-invalid={invalid} placeholder="1405/09/14" value={draft} required={required}
        onChange={handle} onBlur={() => { if (value) setDraft(jalaliInputValue(value)); else if (!draft) setDraft(''); }} />
      {quick && (
        <div className="quick-dates">
          <button type="button" className="chip" onClick={() => onChange(todayIso())}>امروز</button>
          <button type="button" className="chip" onClick={() => onChange(addDays(todayIso(), -1))}>دیروز</button>
        </div>
      )}
      {invalid && <small className="field-error">تاریخ معتبر نیست؛ مثل 1405/09/14 بنویس.</small>}
    </div>
  );
}

/** ساعت ۲۴ساعته (ورودی native در اندروید ۱۲ساعته با AM/PM است و برای سفارش‌های شب خطاخیز). */
export function TimeInput({ value, onChange, label = 'ساعت' }) {
  const [draft, setDraft] = useState(value || '');
  const ref = useRef(null);
  useEffect(() => {
    if (parseTime(draft) !== (value || '')) setDraft(value || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const invalid = Boolean(draft) && !parseTime(draft);
  useEffect(() => { ref.current?.setCustomValidity(invalid ? 'ساعت معتبر نیست (مثال: 22:25)' : ''); }, [invalid]);
  function handle(event) {
    const next = formatTimeTyping(event.target.value);
    setDraft(next);
    const parsed = parseTime(next);
    if (parsed) onChange(parsed);
    else if (!next) onChange('');
  }
  return (
    <div className="date-wrap">
      <input ref={ref} type="text" inputMode="numeric" dir="ltr" autoComplete="off" className={`jalali-input ${invalid ? 'is-invalid' : ''}`}
        aria-label={label} aria-invalid={invalid} placeholder="22:25" value={draft}
        onChange={handle} onBlur={() => { if (value) setDraft(value); }} />
      {invalid && <small className="field-error">ساعت معتبر نیست؛ مثل 22:25 بنویس.</small>}
    </div>
  );
}

export function Segmented({ value, onChange, options, label }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value}
          className={`seg ${value === o.value ? 'active' : ''} ${o.tone ? `seg-${o.tone}` : ''}`} onClick={() => { if (value !== o.value) haptic('light'); onChange(o.value); }}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, children, label }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} aria-label={label} onChange={(e) => { haptic('light'); onChange(e.target.checked); }} />
      <span className="toggle-track" aria-hidden="true"><span /></span>
      {children && <span>{children}</span>}
    </label>
  );
}

/* ───────── نمایش ───────── */
export function Stat({ label, value, unit = 'تومان', tone, hint }) {
  return (
    <article className={`stat ${tone ? `stat-${tone}` : ''}`}>
      <span className="stat-label">{label}</span>
      <strong><Num>{value}</Num></strong>
      <small>{unit}</small>
      {hint && <em>{hint}</em>}
    </article>
  );
}

export const StatusBadge = ({ status, children }) => <span className={`badge badge-${status}`}>{children}</span>;

export function Empty({ icon = 'orders', title, text, action }) {
  return (
    <div className="empty">
      <div className="empty-icon"><Icon name={icon} size={26} /></div>
      <strong>{title}</strong>
      {text && <p className="muted">{text}</p>}
      {action}
    </div>
  );
}

/** دکمهٔ «نمایش همه / کمتر» برای فهرست‌های بلند */
export function ShowMore({ total, limit, expanded, onToggle }) {
  if (total <= limit) return null;
  return (
    <button type="button" className="btn btn-ghost btn-block show-more" onClick={onToggle} aria-expanded={expanded}>
      {expanded ? 'نمایش کمتر' : `نمایش همه (${total})`}
    </button>
  );
}

/** نمودار میله‌ای کوچک (۷ روز اخیر). رنگ از currentColor می‌آید. */
export function Sparkline({ data, label = 'روند کرایه در ۷ روز اخیر' }) {
  const max = Math.max(...data.map((d) => d.fare), 0);
  const w = 7;
  const gap = 5;
  const h = 34;
  return (
    <svg className="spark" width={data.length * (w + gap) - gap} height={h} viewBox={`0 0 ${data.length * (w + gap) - gap} ${h}`} role="img" aria-label={label}>
      {data.map((d, i) => {
        const bar = max > 0 ? Math.max(3, Math.round((d.fare / max) * (h - 2))) : 3;
        const last = i === data.length - 1;
        return <rect key={d.date} x={i * (w + gap)} y={h - bar} width={w} height={bar} rx="3" fill="currentColor" opacity={last ? 1 : d.fare > 0 ? 0.5 : 0.22} />;
      })}
    </svg>
  );
}

export function Skeleton() {
  return (
    <div className="skeleton-stack" aria-busy="true" aria-label="در حال دریافت اطلاعات">
      <div className="skeleton sk-hero" />
      <div className="skeleton sk-card" />
      <div className="skeleton-row"><div className="skeleton sk-small" /><div className="skeleton sk-small" /></div>
      <div className="skeleton sk-card" />
    </div>
  );
}
