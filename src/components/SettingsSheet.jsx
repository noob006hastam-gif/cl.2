import { useState } from 'react';
import { version as APP_VERSION } from '../../package.json';
import { faDigits, normalizeDigits } from '../lib/format';
import { Icon, Segmented, Sheet, Toggle } from './ui';

const ACCENTS = [
  { id: 'teal', label: 'فیروزه‌ای', color: '#2fb995' },
  { id: 'blue', label: 'آبی', color: '#3d97e8' },
  { id: 'amber', label: 'کهربایی', color: '#e0a128' },
  { id: 'violet', label: 'بنفش', color: '#8d6ae0' },
];

const SYNC_TEXT = {
  idle: 'تنظیمات روی این دستگاه و در حساب تو ذخیره می‌شوند.',
  saving: 'در حال ذخیره در حساب…',
  saved: 'با حساب همگام شد؛ با حذف و نصب دوبارهٔ برنامه هم می‌ماند.',
  error: 'ذخیره در حساب ممکن نشد (اینترنت؟). فقط روی این دستگاه ذخیره شد و بعداً دوباره تلاش می‌شود.',
};

function Section({ title, hint, children }) {
  return (
    <section className="set-section">
      <header><h3>{title}</h3>{hint && <p className="muted">{hint}</p>}</header>
      <div className="set-rows">{children}</div>
    </section>
  );
}

function Row({ label, hint, children, stacked = false }) {
  return (
    <div className={`set-row ${stacked ? 'stacked' : ''}`}>
      <div className="set-text"><span className="set-label">{label}</span>{hint && <small className="set-hint">{hint}</small>}</div>
      <div className="set-control">{children}</div>
    </div>
  );
}

/** نرخ کمیسیون: تا وقتی عدد نامعتبر است ذخیره نمی‌شود و خطا نشان می‌دهد. */
function RateInput({ value, onCommit }) {
  const [draft, setDraft] = useState(faDigits(value).replace('٫', '.'));
  const parsed = Number(normalizeDigits(draft).replace(/[٫,،]/g, '.'));
  const valid = draft.trim() !== '' && Number.isFinite(parsed) && parsed >= 0 && parsed <= 100;
  return (
    <div className="rate-field">
      <div className="rate-wrap">
        <input inputMode="decimal" dir="ltr" value={draft} aria-label="نرخ کمیسیون به درصد" aria-invalid={!valid}
          onChange={(e) => {
            setDraft(e.target.value);
            const n = Number(normalizeDigits(e.target.value).replace(/[٫,،]/g, '.'));
            if (e.target.value.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= 100) onCommit(n);
          }}
          onBlur={() => { if (!valid) setDraft(faDigits(value).replace('٫', '.')); }} />
        <span>٪</span>
      </div>
      {!valid && <small className="field-error">عددی بین ۰ تا ۱۰۰ بنویس.</small>}
    </div>
  );
}

function PasswordBox({ onChangePassword }) {
  const [password, setPassword] = useState('');
  const [state, setState] = useState(null); // { type, text }
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true); setState(null);
    const result = await onChangePassword(password);
    setBusy(false);
    if (result.ok) { setPassword(''); setState({ type: 'ok', text: 'رمز عبور تغییر کرد.' }); } else setState({ type: 'error', text: result.error });
  }
  return (
    <form className="pw-box" onSubmit={submit}>
      <input type="password" dir="ltr" autoComplete="new-password" minLength={6} required placeholder="رمز جدید (حداقل ۶ کاراکتر)"
        aria-label="رمز عبور جدید" value={password} onChange={(e) => setPassword(e.target.value)} />
      <button type="submit" className="btn btn-soft" disabled={busy || password.length < 6}>{busy ? 'کمی صبر کن…' : 'تغییر رمز'}</button>
      {state && <p className={`alert alert-${state.type === 'ok' ? 'ok' : 'error'}`} role={state.type === 'ok' ? 'status' : 'alert'}>{state.text}</p>}
    </form>
  );
}

export default function SettingsSheet({ settings, update, onReset, sync, user, onChangePassword, onSignOut, onClose }) {
  const set = (key) => (value) => update({ [key]: value });
  return (
    <Sheet wide title="تنظیمات" onClose={onClose}>
      <div className="settings">
        <Section title="ظاهر">
          <Row label="تم" stacked>
            <Segmented label="تم" value={settings.theme} onChange={set('theme')}
              options={[{ value: 'auto', label: 'خودکار' }, { value: 'light', label: 'روشن' }, { value: 'dark', label: 'تاریک' }]} />
          </Row>
          <Row label="رنگ برنامه" stacked>
            <div className="swatches" role="radiogroup" aria-label="رنگ برنامه">
              {ACCENTS.map((a) => (
                <button key={a.id} type="button" role="radio" aria-checked={settings.accent === a.id} aria-label={a.label}
                  className={`swatch ${settings.accent === a.id ? 'active' : ''}`} style={{ '--sw': a.color }} onClick={() => update({ accent: a.id })}>
                  {settings.accent === a.id && <Icon name="check" size={18} />}
                  <span>{a.label}</span>
                </button>
              ))}
            </div>
          </Row>
          <Row label="اندازهٔ متن" stacked>
            <Segmented label="اندازهٔ متن" value={settings.textSize} onChange={set('textSize')}
              options={[{ value: 'small', label: 'کوچک' }, { value: 'normal', label: 'معمولی' }, { value: 'large', label: 'بزرگ' }]} />
          </Row>
          <Row label="لرزش سبک" hint="فقط در برنامهٔ اندروید"><Toggle label="لرزش سبک" checked={settings.haptics} onChange={set('haptics')} /></Row>
          <Row label="جمع‌شدن دکمهٔ «سفارش جدید» با اسکرول"><Toggle label="جمع‌شدن دکمهٔ شناور با اسکرول" checked={settings.fabCollapse} onChange={set('fabCollapse')} /></Row>
        </Section>

        <Section title="محاسبات" hint="این موارد روی همهٔ گزارش‌ها، حتی قدیمی‌ها، اثر می‌گذارند؛ داده‌ای تغییر نمی‌کند.">
          <Row stacked label="نرخ کمیسیون دفتر" hint="پیش‌فرض ۲۰٪؛ اگر دفتر نرخ را عوض کرد این‌جا تغییر بده."><RateInput value={settings.commissionRate} onCommit={set('commissionRate')} /></Row>
          <Row stacked label="شروع روز کاری" hint="مثلاً با «۵ صبح»، سفارش‌های ساعت ۲ بامداد هنوز «امروز»ِ دیروز حساب می‌شوند (فقط برای «امروز» و تاریخ پیش‌فرض سفارش).">
            <select aria-label="شروع روز کاری" value={settings.dayStartHour} onChange={(e) => update({ dayStartHour: Number(e.target.value) })}>
              <option value={0}>نیمه‌شب</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((h) => <option key={h} value={h}>{faDigits(h)} صبح</option>)}
            </select>
          </Row>
          <Row stacked label="حد تحمل اختلاف (کارمزد پوز)" hint="اختلاف‌های ریز تا این مبلغ «تراز» حساب می‌شوند و جداگانه نمایش داده می‌شوند. ۰ یعنی کوچک‌ترین اختلاف هم نشان داده شود.">
            <select aria-label="حد تحمل اختلاف" value={settings.balanceTolerance} onChange={(e) => update({ balanceTolerance: Number(e.target.value) })}>
              <option value={0}>بدون تحمل</option>
              {[1000, 2000, 3000, 5000, 10000].map((n) => <option key={n} value={n}>تا {faDigits(n.toLocaleString('en-US'))} تومان</option>)}
            </select>
          </Row>
        </Section>

        <Section title="پیش‌فرض‌ها">
          <Row label="صفحهٔ شروع" stacked>
            <Segmented label="صفحهٔ شروع" value={settings.startTab} onChange={set('startTab')}
              options={[{ value: 'overview', label: 'داشبورد' }, { value: 'orders', label: 'سفارش‌ها' }]} />
          </Row>
          <Row stacked label="بازهٔ پیش‌فرض هنگام باز شدن برنامه">
            <select aria-label="بازهٔ پیش‌فرض" value={settings.defaultPeriod} onChange={(e) => update({ defaultPeriod: e.target.value })}>
              <option value="today">امروز</option><option value="yesterday">دیروز</option><option value="week">۷ روز اخیر</option>
              <option value="month">این ماه</option><option value="all">همه</option>
            </select>
          </Row>
          <Row label="وضعیت سفارش جدید" stacked>
            <Segmented label="وضعیت پیش‌فرض" value={settings.newOrderStatus} onChange={set('newOrderStatus')}
              options={[{ value: 'settled', label: 'تسویه‌شده', tone: 'ok' }, { value: 'pending', label: 'در انتظار', tone: 'warn' }]} />
          </Row>
          <Row label="نوع دریافت مستقیم" stacked>
            <Segmented label="نوع دریافت پیش‌فرض" value={settings.newOrderDirect} onChange={set('newOrderDirect')}
              options={[{ value: 'cash', label: 'نقدی' }, { value: 'card', label: 'کارت‌به‌کارت' }]} />
          </Row>
          <p className="muted set-note">پیش‌فرض‌ها فقط در دفعهٔ بعد که برنامه باز می‌شود یا سفارش جدید می‌سازی اعمال می‌شوند.</p>
        </Section>

        <Section title="فرم سفارش" hint="فیلدی که استفاده نمی‌کنی را پنهان کن تا ثبت سریع‌تر شود. اگر سفارشی قبلاً مقدار داشته باشد، هنگام ویرایش همچنان دیده می‌شود.">
          <Row label="نمایش «پوز دفتر»"><Toggle label="نمایش پوز دفتر" checked={settings.showPos} onChange={set('showPos')} /></Row>
          <Row label="نمایش «خرید از جیب پیک»"><Toggle label="نمایش خرید از جیب پیک" checked={settings.showPurchase} onChange={set('showPurchase')} /></Row>
        </Section>

        <Section title="فهرست‌ها" hint="چند مورد در ابتدا نشان داده شود (بقیه با «نمایش همه»).">
          <Row label="تسویه‌ها">
            <select aria-label="تعداد تسویه‌ها" value={settings.limitSettlements} onChange={(e) => update({ limitSettlements: Number(e.target.value) })}>
              {[3, 5, 10].map((n) => <option key={n} value={n}>{faDigits(n)} مورد</option>)}
            </select>
          </Row>
          <Row label="ریز روزانه">
            <select aria-label="تعداد روزها" value={settings.limitDays} onChange={(e) => update({ limitDays: Number(e.target.value) })}>
              {[7, 14, 31].map((n) => <option key={n} value={n}>{faDigits(n)} روز</option>)}
            </select>
          </Row>
          <Row label="هزینه‌های موتور">
            <select aria-label="تعداد هزینه‌ها" value={settings.limitExpenses} onChange={(e) => update({ limitExpenses: Number(e.target.value) })}>
              {[10, 20, 50].map((n) => <option key={n} value={n}>{faDigits(n)} مورد</option>)}
            </select>
          </Row>
        </Section>

        <Section title="حساب">
          <Row label="ایمیل"><span className="set-email" dir="ltr">{user.email}</span></Row>
          <Row label="تغییر رمز عبور" stacked><PasswordBox onChangePassword={onChangePassword} /></Row>
          <Row label="خروج از حساب"><button type="button" className="btn btn-ghost" onClick={onSignOut}><Icon name="logout" size={18} /> خروج</button></Row>
        </Section>

        <footer className="set-foot">
          <p className={`muted set-sync set-sync-${sync}`} role="status">{SYNC_TEXT[sync]}</p>
          <button type="button" className="btn btn-ghost" onClick={onReset}>بازنشانی همهٔ تنظیمات به پیش‌فرض</button>
          <p className="muted">Courier Ledger · نسخه {APP_VERSION}</p>
        </footer>
      </div>
    </Sheet>
  );
}
