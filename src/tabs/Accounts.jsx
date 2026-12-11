import { useState } from 'react';
import { money, pctLabel } from '../lib/format';
import { useSettings } from '../lib/settings';
import { reconciliationState } from '../lib/calc';
import { jalaliDate, weekdayName } from '../lib/jalali';
import { isNativeApp } from '../lib/exporter';
import { Empty, Icon, Menu, Num, ShowMore, Stat } from '../components/ui';
import ReconCard from '../components/ReconCard';

function SettlementItem({ s, counted, partial, onFocus, onEdit, onDelete }) {
  return (
    <li className="settle">
      <div className="settle-head">
        <strong><Num>{jalaliDate(s.period_start)}</Num> تا <Num>{jalaliDate(s.period_end)}</Num></strong>
        {counted
          ? <span className={`badge ${partial ? 'badge-pending' : 'badge-settled'}`}>{partial ? 'بخشی در بازه' : 'در محاسبهٔ این بازه'}</span>
          : <span className="badge badge-muted">خارج از بازه</span>}
      </div>
      <dl className="settle-grid">
        <div><dt>واریزی دفتر</dt><dd><Num>{money(s.office_transfer_received)}</Num></dd></div>
        <div><dt>نقد تحویلی</dt><dd><Num>{money(s.cash_handed_over)}</Num></dd></div>
        <div><dt>کمیسیون پرداختی</dt><dd><Num>{money(s.commission_paid)}</Num></dd></div>
      </dl>
      {s.notes && <p className="muted settle-notes">{s.notes}</p>}
      <div className="settle-actions">
        <button type="button" className="btn btn-soft" onClick={() => onFocus(s)}>تطبیق این دوره</button>
        <button type="button" className="icon-btn" aria-label="ویرایش تسویه" onClick={() => onEdit(s)}><Icon name="edit" size={18} /></button>
        <button type="button" className="icon-btn danger-text" aria-label="حذف تسویه" onClick={() => onDelete(s)}><Icon name="trash" size={18} /></button>
      </div>
    </li>
  );
}

export default function Accounts({
  stats, rec, partial, periodSettlements, settlements, daily,
  onAddSettlement, onEditSettlement, onDeleteSettlement, onFocusSettlement, onExport, onCopySummary, onShareSummary, onPrint, onOpenSettings,
}) {
  const { settings } = useSettings();
  const [allSettlements, setAllSettlements] = useState(false);
  const [allDays, setAllDays] = useState(false);
  const counted = new Set(periodSettlements.map((s) => s.id));
  // تسویه‌هایی که در محاسبهٔ همین بازه‌اند همیشه اول و دیده می‌شوند؛ بقیه فقط تا سقف ۳ مورد.
  const orderedSettlements = [...settlements].sort((a, b) => Number(counted.has(b.id)) - Number(counted.has(a.id)));
  const settlementLimit = Math.max(settings.limitSettlements, counted.size);
  const shownSettlements = allSettlements ? orderedSettlements : orderedSettlements.slice(0, settlementLimit);
  const DAY_LIMIT = settings.limitDays;
  const shownDays = allDays ? daily : daily.slice(0, DAY_LIMIT);
  const partialIds = new Set(partial.map((s) => s.id));
  const commissionState = reconciliationState(rec.commissionRemaining);

  return (
    <div className="stack">
      <ReconCard variant="full" stats={stats} rec={rec} partial={partial} settlementCount={periodSettlements.length}
        onFocusSettlement={onFocusSettlement} onAddSettlement={onAddSettlement} />

      <section className="card">
        <header className="card-head"><h2>کمیسیون {pctLabel(settings.commissionRate)} دفتر</h2>
          <span className={`pill pill-${commissionState.kind === 'short' ? 'warn' : commissionState.kind === 'over' ? 'info' : 'ok'}`}>
            {commissionState.kind === 'short' ? 'پرداخت‌نشده دارد' : commissionState.kind === 'over' ? 'بیش از حد پرداخت‌شده' : 'تسویه است'}
          </span>
        </header>
        <div className="stats stats-3">
          <Stat label="محاسبه‌شده" value={money(stats.commission)} />
          <Stat label="پرداخت‌شده" value={money(rec.commissionPaid)} />
          <Stat label={commissionState.kind === 'over' ? 'اضافه‌پرداخت' : 'مانده'} value={money(commissionState.amount)} tone={commissionState.kind === 'short' ? 'warn' : undefined} />
        </div>
        <p className="muted">کمیسیون جدا حساب می‌شود و از تطبیق کرایه کم نمی‌شود. «پرداخت‌شده» از تسویه‌های هم‌پوشان با بازه می‌آید.</p>
      </section>

      <section className="card">
        <header className="card-head"><h2>ریز روزانه</h2><span className="muted">برای مقایسه با کارت‌های روزانهٔ اپ دفتر</span></header>
        {daily.length === 0 ? <Empty icon="calendar" title="روزی با سفارش در این بازه نیست" /> : (
          <ul className="daily">
            {shownDays.map((d) => (
              <li key={d.date}>
                <div className="daily-head">
                  <strong>{weekdayName(d.date)} <Num>{jalaliDate(d.date)}</Num></strong>
                  <span className="muted">{d.count} سفارش{d.cancelled ? ` (+${d.cancelled} لغو)` : ''}</span>
                </div>
                <dl className="daily-grid">
                  <div><dt>کرایه</dt><dd><Num>{money(d.fare)}</Num></dd></div>
                  <div><dt>کمیسیون</dt><dd><Num>{money(d.commission)}</Num></dd></div>
                  <div><dt>کارکرد</dt><dd><Num>{money(d.net)}</Num></dd></div>
                  <div><dt>دریافتی مستقیم</dt><dd><Num>{money(d.direct)}</Num></dd></div>
                </dl>
              </li>
            ))}
          </ul>
        )}
        <ShowMore total={daily.length} limit={DAY_LIMIT} expanded={allDays} onToggle={() => setAllDays((v) => !v)} />
      </section>

      <section className="card">
        <header className="card-head">
          <h2>تاریخچهٔ تسویه‌ها</h2>
          <button type="button" className="btn btn-primary" onClick={onAddSettlement}><Icon name="plus" size={18} /> ثبت تسویه</button>
        </header>
        {settlements.length === 0 ? (
          <Empty icon="accounts" title="هنوز تسویه‌ای ثبت نشده" text="وقتی دفتر پولی واریز کرد یا کمیسیون دادی، اینجا ثبتش کن." />
        ) : (
          <ul className="settle-list">
            {shownSettlements.map((s) => (
              <SettlementItem key={s.id} s={s} counted={counted.has(s.id)} partial={partialIds.has(s.id)}
                onFocus={onFocusSettlement} onEdit={onEditSettlement} onDelete={onDeleteSettlement} />
            ))}
          </ul>
        )}
        <ShowMore total={settlements.length} limit={settlementLimit} expanded={allSettlements} onToggle={() => setAllSettlements((v) => !v)} />
      </section>

      <section className="card">
        <header className="card-head"><h2>گزارش و خروجی</h2></header>
        <div className="actions-grid">
          <button type="button" className="btn btn-soft" onClick={onCopySummary}><Icon name="copy" size={18} /> کپی خلاصهٔ گزارش</button>
          {isNativeApp() && <button type="button" className="btn btn-soft" onClick={onShareSummary}><Icon name="share" size={18} /> ارسال خلاصه</button>}
          <Menu icon="download" label="دانلود CSV" align="start" items={[
            { label: 'سفارش‌های این بازه', icon: 'download', onClick: () => onExport('orders-period') },
            { label: 'همهٔ سفارش‌ها', icon: 'download', onClick: () => onExport('orders-all') },
            { label: 'هزینه‌های موتور', icon: 'download', onClick: () => onExport('expenses') },
            { label: 'تسویه‌ها', icon: 'download', onClick: () => onExport('settlements') },
          ]} />
          {!isNativeApp() && <button type="button" className="btn btn-ghost" onClick={onPrint}><Icon name="printer" size={18} /> چاپ / PDF</button>}
        </div>
      </section>

      <button type="button" className="btn btn-ghost btn-block settings-entry" onClick={onOpenSettings}><Icon name="settings" size={18} /> تنظیمات برنامه</button>
    </div>
  );
}
