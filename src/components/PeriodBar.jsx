import { useState } from 'react';
import { activePresetId, periodLabel, periodPresets } from '../lib/jalali';
import { Icon, JalaliDateInput } from './ui';

/** یک انتخابگر بازه برای کل برنامه (قبلاً در هر تب یک نسخهٔ جدا و تکراری بود). */
export default function PeriodBar({ from, to, onChange }) {
  const presets = periodPresets();
  const active = activePresetId(from, to);
  const [customOpen, setCustomOpen] = useState(false);
  const showCustom = customOpen || active === 'custom';
  const reversed = from && to && from > to;

  return (
    <section className="period" aria-label="بازهٔ زمانی گزارش">
      <div className="period-chips" role="group" aria-label="بازهٔ سریع">
        {presets.map((p) => (
          <button key={p.id} type="button" className={`chip ${active === p.id && !showCustom ? 'active' : ''}`}
            aria-pressed={active === p.id && !showCustom}
            onClick={() => { setCustomOpen(false); onChange(p.from, p.to); }}>
            {p.label}
          </button>
        ))}
        <button type="button" className={`chip ${showCustom ? 'active' : ''}`} aria-pressed={showCustom}
          onClick={() => setCustomOpen((v) => !v)}>
          <Icon name="calendar" size={15} /> دلخواه
        </button>
      </div>
      <p className="period-label"><Icon name="calendar" size={15} /> {periodLabel(reversed ? to : from, reversed ? from : to)}</p>
      {showCustom && (
        <div className="period-custom">
          <label><span>از تاریخ</span><JalaliDateInput label="از تاریخ شمسی" value={from} onChange={(v) => onChange(v, to)} /></label>
          <label><span>تا تاریخ</span><JalaliDateInput label="تا تاریخ شمسی" value={to} onChange={(v) => onChange(from, v)} /></label>
          {reversed && <small className="field-error">تاریخ شروع بعد از پایان است؛ خودکار جابه‌جا حساب شد.</small>}
        </div>
      )}
    </section>
  );
}
