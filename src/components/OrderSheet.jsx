import { useRef, useState } from 'react';
import { normalizeDigits, nowTime, toAmount } from '../lib/format';
import { isValidIso, todayIso } from '../lib/jalali';
import { number } from '../lib/calc';
import { useSettings } from '../lib/settings';
import { Field, JalaliDateInput, MoneyInput, Segmented, Sheet, TimeInput } from './ui';

const amountText = (v) => (number(v) > 0 ? String(Math.round(number(v))) : '');

function initialForm(order, settings) {
  if (!order) {
    return {
      order_number: '', order_date: todayIso(), order_time: nowTime(), fare: '', invoice_amount: '',
      direct_mode: settings.newOrderDirect, cash_received: '', card_transfer: '', office_pos: '',
      personal_purchase: '', status: settings.newOrderStatus, notes: '',
    };
  }
  const cash = number(order.cash_received);
  const card = number(order.card_transfer);
  return {
    order_number: String(order.order_number ?? ''),
    order_date: order.order_date,
    order_time: (order.order_time || '').slice(0, 5),
    fare: order.fare === null || order.fare === undefined ? '' : String(Math.round(number(order.fare))),
    invoice_amount: amountText(order.invoice_amount),
    // اصلاح باگ قدیمی: سفارشِ دارای هر دو نوع دریافت، هنگام ویرایش بی‌صدا به یک مبلغ تبدیل می‌شد.
    direct_mode: cash > 0 && card > 0 ? 'both' : card > 0 ? 'card' : 'cash',
    cash_received: amountText(cash),
    card_transfer: amountText(card),
    office_pos: amountText(order.office_pos),
    personal_purchase: amountText(order.personal_purchase),
    status: order.status || 'settled',
    notes: order.notes || '',
  };
}

function toPayload(form) {
  const cash = toAmount(form.cash_received);
  const card = toAmount(form.card_transfer);
  const personal = toAmount(form.personal_purchase);
  return {
    order_number: normalizeDigits(form.order_number).trim(),
    order_date: form.order_date,
    order_time: form.order_time || null,
    fare: toAmount(form.fare),
    invoice_amount: toAmount(form.invoice_amount),
    cash_received: form.direct_mode === 'card' ? 0 : cash,
    card_transfer: form.direct_mode === 'cash' ? 0 : card,
    office_pos: toAmount(form.office_pos),
    personal_purchase: personal,
    status: form.status,
    notes: form.notes.trim(),
  };
}

export default function OrderSheet({ order, busy, onSave, onClose }) {
  const { settings } = useSettings();
  const [form, setForm] = useState(() => initialForm(order, settings));
  const [error, setError] = useState('');
  const again = useRef(false);
  const formRef = useRef(null);
  const numberRef = useRef(null);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const editing = Boolean(order);
  // فیلد پنهان‌شده در تنظیمات، اگر سفارش قبلاً مقدار داشته باشد همچنان دیده می‌شود (تا داده بی‌صدا از دست نرود).
  const [hadPos] = useState(() => Boolean(order) && number(order.office_pos) > 0);
  const [hadPurchase] = useState(() => Boolean(order) && number(order.personal_purchase) > 0);
  const showPos = settings.showPos || hadPos;
  const showPurchase = settings.showPurchase || hadPurchase;

  function changeMode(mode) {
    setForm((f) => {
      const total = toAmount(f.cash_received) + toAmount(f.card_transfer);
      const keep = total > 0 ? String(total) : '';
      if (mode === 'cash') return { ...f, direct_mode: mode, cash_received: keep, card_transfer: '' };
      if (mode === 'card') return { ...f, direct_mode: mode, card_transfer: keep, cash_received: '' };
      return { ...f, direct_mode: mode };
    });
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (!isValidIso(form.order_date)) { setError('تاریخ سفارش معتبر نیست.'); return; }
    const nextAgain = again.current;
    again.current = false;
    const ok = await onSave(toPayload(form), { editingId: order?.id, again: nextAgain });
    if (ok && nextAgain) {
      // برای ثبت پشت‌سرهم: تاریخ، نوع دریافت و وضعیت می‌ماند؛ بقیه پاک می‌شود.
      setForm((f) => ({
        ...initialForm(null, settings), order_date: f.order_date, direct_mode: f.direct_mode === 'both' ? 'cash' : f.direct_mode, status: f.status,
      }));
      setTimeout(() => numberRef.current?.focus(), 50);
    }
  }

  return (
    <Sheet
      title={editing ? 'ویرایش سفارش' : 'سفارش جدید'}
      onClose={onClose}
      footer={(
        <>
          <button type="submit" form="order-form" className="btn btn-primary grow" disabled={busy}>
            {busy ? 'در حال ذخیره…' : editing ? 'ذخیرهٔ تغییرات' : 'ذخیرهٔ سفارش'}
          </button>
          {!editing && (
            <button type="button" className="btn btn-soft" disabled={busy}
              onClick={() => { again.current = true; formRef.current?.requestSubmit(); }}>
              ذخیره و بعدی
            </button>
          )}
        </>
      )}
    >
      <form id="order-form" ref={formRef} className="form" onSubmit={submit}>
        <div className="form-row">
          <Field label="شمارهٔ سفارش">
            <input ref={numberRef} value={form.order_number} autoFocus={!editing} required enterKeyHint="next"
              onChange={(e) => set({ order_number: normalizeDigits(e.target.value) })} />
          </Field>
          <Field label="کرایهٔ پیک">
            <MoneyInput value={form.fare} required onChange={(v) => set({ fare: v })} />
          </Field>
        </div>

        <div className="form-row">
          <Field label="تاریخ" as="div">
            <JalaliDateInput label="تاریخ سفارش (شمسی)" value={form.order_date} required quick onChange={(v) => set({ order_date: v })} />
          </Field>
          <Field label="ساعت (۲۴ساعته)" as="div">
            <TimeInput label="ساعت سفارش" value={form.order_time} onChange={(v) => set({ order_time: v })} />
          </Field>
        </div>

        <fieldset className="group">
          <legend>دریافت و پوز</legend>
          <Field label="مبلغ فاکتور مغازه">
            <MoneyInput value={form.invoice_amount} onChange={(v) => set({ invoice_amount: v })} />
          </Field>

          <Field label="دریافتی مستقیم از مشتری" as="div">
            <Segmented label="نوع دریافت مستقیم" value={form.direct_mode} onChange={changeMode}
              options={[{ value: 'cash', label: 'نقدی' }, { value: 'card', label: 'کارت‌به‌کارت' }, { value: 'both', label: 'هر دو' }]} />
          </Field>
          {form.direct_mode === 'both' ? (
            <div className="form-row">
              <Field label="نقدی"><MoneyInput value={form.cash_received} onChange={(v) => set({ cash_received: v })} /></Field>
              <Field label="کارت‌به‌کارت"><MoneyInput value={form.card_transfer} onChange={(v) => set({ card_transfer: v })} /></Field>
            </div>
          ) : (
            <Field label={form.direct_mode === 'card' ? 'مبلغ کارت‌به‌کارت' : 'مبلغ نقدی'}>
              <MoneyInput
                value={form.direct_mode === 'card' ? form.card_transfer : form.cash_received}
                onChange={(v) => set(form.direct_mode === 'card' ? { card_transfer: v } : { cash_received: v })} />
            </Field>
          )}

          {showPos && (
            <Field label="کل مبلغ پوز دفتر" hint="هرچه روی کارت‌خوان دفتر کشیده شده: فاکتور + کرایه (+ خرید شخصی، اگر در پوز بوده)">
              <MoneyInput value={form.office_pos} onChange={(v) => set({ office_pos: v })} />
            </Field>
          )}
        </fieldset>

        {showPurchase && (
          <fieldset className="group">
            <legend>خرید از جیب پیک</legend>
            <Field label="مبلغ خریدی که برای مشتری از جیب خودت دادی" hint="این مبلغ ۱۰۰٪ به «طلب از دفتر» اضافه می‌شود و در پایهٔ کمیسیون نمی‌آید.">
              <MoneyInput value={form.personal_purchase} onChange={(v) => set({ personal_purchase: v })} />
            </Field>
          </fieldset>
        )}

        <Field label="وضعیت" as="div">
          <Segmented label="وضعیت سفارش" value={form.status} onChange={(v) => set({ status: v })}
            options={[
              { value: 'settled', label: 'تسویه‌شده', tone: 'ok' },
              { value: 'pending', label: 'در انتظار', tone: 'warn' },
              { value: 'cancelled', label: 'لغوشده', tone: 'danger' },
            ]} />
        </Field>
        {form.status === 'cancelled' && <p className="note note-warn">سفارش لغوشده در هیچ‌کدام از جمع‌ها و تطبیق‌ها حساب نمی‌شود.</p>}

        <Field label="یادداشت">
          <textarea rows="2" value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
        {error && <p className="field-error" role="alert">{error}</p>}
      </form>
    </Sheet>
  );
}

