import { useState } from 'react';
import { toAmount } from '../lib/format';
import { isValidIso, jalaliDate } from '../lib/jalali';
import { Field, JalaliDateInput, MoneyInput, Sheet } from './ui';

export default function SettlementSheet({ settlement, defaultRange, busy, onSave, onClose }) {
  const editing = Boolean(settlement);
  const [form, setForm] = useState(() => ({
    period_start: settlement?.period_start || defaultRange.from,
    period_end: settlement?.period_end || defaultRange.to,
    office_transfer_received: settlement?.office_transfer_received ? String(Math.round(Number(settlement.office_transfer_received))) : '',
    cash_handed_over: settlement?.cash_handed_over ? String(Math.round(Number(settlement.cash_handed_over))) : '',
    commission_paid: settlement?.commission_paid ? String(Math.round(Number(settlement.commission_paid))) : '',
    notes: settlement?.notes || '',
  }));
  const [error, setError] = useState('');
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  async function submit(event) {
    event.preventDefault();
    if (!isValidIso(form.period_start) || !isValidIso(form.period_end)) { setError('تاریخ شروع و پایان دوره را درست وارد کن.'); return; }
    if (form.period_end < form.period_start) { setError('پایان دوره نمی‌تواند قبل از شروع باشد.'); return; }
    const amounts = [form.office_transfer_received, form.cash_handed_over, form.commission_paid].map(toAmount);
    if (!amounts.some((a) => a > 0)) { setError('حداقل یکی از سه مبلغ را وارد کن.'); return; }
    setError('');
    await onSave({
      period_start: form.period_start,
      period_end: form.period_end,
      office_transfer_received: amounts[0],
      cash_handed_over: amounts[1],
      commission_paid: amounts[2],
      notes: form.notes.trim(),
    }, settlement?.id);
  }

  return (
    <Sheet
      title={editing ? 'ویرایش تسویه' : 'ثبت تسویه با دفتر'}
      onClose={onClose}
      footer={<button type="submit" form="settlement-form" className="btn btn-primary grow" disabled={busy}>{busy ? 'در حال ذخیره…' : editing ? 'ذخیرهٔ تغییرات' : 'ثبت تسویه'}</button>}
    >
      <form id="settlement-form" className="form" onSubmit={submit}>
        <p className="note">دورهٔ تسویه را همان بازه‌ای بگذار که دفتر حساب کرده ({jalaliDate(form.period_start)} تا {jalaliDate(form.period_end)}).</p>
        <div className="form-row">
          <Field label="شروع دوره" as="div"><JalaliDateInput label="شروع دوره (شمسی)" value={form.period_start} required onChange={(v) => set({ period_start: v })} /></Field>
          <Field label="پایان دوره" as="div"><JalaliDateInput label="پایان دوره (شمسی)" value={form.period_end} required onChange={(v) => set({ period_end: v })} /></Field>
        </div>
        <Field label="واریزی دفتر به تو" hint="مبلغی که دفتر برای کرایه‌ها به حسابت ریخته"><MoneyInput value={form.office_transfer_received} onChange={(v) => set({ office_transfer_received: v })} /></Field>
        <Field label="پول نقد تحویل‌داده‌شده به دفتر" hint="بخشی از کرایه‌ات که نقد گرفتی و به دفتر دادی؛ به «طلب از دفتر» اضافه می‌شود."><MoneyInput value={form.cash_handed_over} onChange={(v) => set({ cash_handed_over: v })} /></Field>
        <Field label="کمیسیونی که پرداخت کردی" hint="پرداخت‌شده در اپ دفتر"><MoneyInput value={form.commission_paid} onChange={(v) => set({ commission_paid: v })} /></Field>
        <Field label="یادداشت"><input value={form.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
        {error && <p className="field-error" role="alert">{error}</p>}
      </form>
    </Sheet>
  );
}
