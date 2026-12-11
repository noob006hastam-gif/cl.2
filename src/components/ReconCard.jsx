import { reconciliationState } from '../lib/calc';
import { money } from '../lib/format';
import { jalaliDate } from '../lib/jalali';
import { useSettings } from '../lib/settings';
import { Icon, Num } from './ui';

const STATE_COPY = {
  balanced: { tone: 'ok', icon: 'check', title: 'تراز است', text: 'کرایه، خرید شخصی و نقد تحویلی با دریافتی مستقیم و واریزی دفتر می‌خواند.' },
  short: { tone: 'warn', icon: 'alert', title: 'طلب از دفتر', text: 'این مبلغ هنوز نه دستت رسیده و نه دفتر واریز کرده؛ با دفتر (یا مشتری) پیگیری کن.' },
  over: { tone: 'info', icon: 'alert', title: 'اضافه‌دریافت', text: 'بیشتر از کرایه و خرید ثبت‌شده دریافت شده؛ سفارش یا مبلغی جا افتاده یا تسویه تکراری است.' },
};

const resultLabel = (kind) => (kind === 'over' ? 'اضافه‌دریافت' : kind === 'short' ? 'طلب از دفتر' : 'مانده');

export default function ReconCard({
  stats, rec, partial, settlementCount, variant = 'summary', onFocusSettlement, onAddSettlement, onOpenAccounts,
}) {
  const { settings } = useSettings();
  const tolerance = settings.balanceTolerance;
  // «طلب از دفتر» = کرایه − دریافتی مستقیم + خرید از جیب پیک + نقد تحویلی به دفتر − واریزی دفتر
  const state = reconciliationState(rec.claim, tolerance);
  const fareOnly = reconciliationState(rec.difference, tolerance);
  const copy = STATE_COPY[state.kind];
  const full = variant === 'full';
  const hasPurchase = stats.personalPurchase > 0;
  const hasHandover = rec.cashHandedOver > 0;

  return (
    <section className={`card recon recon-${copy.tone}`} aria-label="طلب از دفتر">
      <header className="card-head">
        <h2><Icon name="scale" size={20} /> تطبیق با دفتر</h2>
        <span className={`pill pill-${copy.tone}`}><Icon name={copy.icon} size={14} /> {copy.title}</span>
      </header>

      {full ? (
        <dl className="equation">
          <div><dt>جمع کرایه</dt><dd><Num>{money(stats.fare)}</Num></dd></div>
          <div className="minus"><dt>دریافتی مستقیم <small>(نقد {money(stats.cash)} + کارت {money(stats.card)})</small></dt><dd><Num>{money(stats.direct)}</Num></dd></div>
          {hasPurchase && <div className="plus"><dt>خرید از جیب پیک <small>(۱۰۰٪ برمی‌گردد)</small></dt><dd><Num>{money(stats.personalPurchase)}</Num></dd></div>}
          {hasHandover && <div className="plus"><dt>نقد تحویلی به دفتر <small>(بخشی از کرایه‌ات)</small></dt><dd><Num>{money(rec.cashHandedOver)}</Num></dd></div>}
          <div className="minus"><dt>واریزی دفتر به تو</dt><dd><Num>{money(rec.officePaid)}</Num></dd></div>
          <div className={`result result-${copy.tone}`}><dt>{resultLabel(state.kind)}</dt><dd><Num>{money(state.amount)}</Num></dd></div>
        </dl>
      ) : (
        <div className={`recon-amount recon-amount-${copy.tone}`}>
          <strong><Num>{money(state.amount)}</Num></strong><small>تومان {state.kind === 'balanced' ? '' : resultLabel(state.kind)}</small>
        </div>
      )}
      <p className="muted recon-text">{copy.text}</p>

      {state.kind === 'balanced' && state.residual !== 0 && (
        <p className="note recon-residual">
          اختلاف جزئی <Num>{money(Math.abs(state.residual))}</Num> تومان {state.residual > 0 ? '(کمتر دریافت‌شده)' : '(بیشتر دریافت‌شده)'}
          در حد تحمل تنظیم‌شده (<Num>{money(tolerance)}</Num>) است؛ احتمالاً کارمزد پوز. تراز حساب شد.
        </p>
      )}

      {(hasPurchase || hasHandover) && (
        <p className="muted recon-sub">
          فقط کرایه (بدون خرید و نقد تحویلی): {fareOnly.kind === 'balanced' ? 'تراز' : `${resultLabel(fareOnly.kind)} ${money(fareOnly.amount)}`}
          {' '}— اگر واریزی دفتر شامل بازپرداخت خرید یا نقد تحویلی است، ردیف‌های بالا همان را جبران می‌کنند.
        </p>
      )}

      {settlementCount === 0 && (stats.fare > 0 || hasPurchase) && (
        <div className="note">
          برای این بازه هیچ تسویه‌ای ثبت نشده؛ پس واریزی دفتر صفر حساب شده است.
          {onAddSettlement && <button type="button" className="text-btn" onClick={onAddSettlement}>ثبت تسویه</button>}
        </div>
      )}

      {partial.length > 0 && (
        <div className="note note-warn">
          <strong>توجه:</strong> {partial.length} تسویه فقط بخشی‌اش در این بازه است ولی کامل حساب شده؛ عدد بالا برای بازهٔ کوتاه‌تر از دورهٔ تسویه دقیق نیست.
          <div className="chips-row">
            {partial.slice(0, 3).map((s) => (
              <button key={s.id} type="button" className="chip" onClick={() => onFocusSettlement(s)}>
                هم‌بازه با {jalaliDate(s.period_start)} تا {jalaliDate(s.period_end)}
              </button>
            ))}
          </div>
        </div>
      )}

      {!full && onOpenAccounts && (
        <button type="button" className="link-btn" onClick={onOpenAccounts}>جزئیات تطبیق و ریز روزانه <Icon name="chevron" size={16} /></button>
      )}
    </section>
  );
}
