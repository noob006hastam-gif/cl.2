import { useState } from 'react';
import { EXPENSE_CATEGORIES, toAmount } from '../lib/format';
import { isValidIso, todayIso } from '../lib/jalali';
import { Field, JalaliDateInput, MoneyInput, Segmented, Sheet } from './ui';

export default function ExpenseSheet({ expense, busy, onSave, onClose }) {
  const editing = Boolean(expense);
  const [form, setForm] = useState(() => ({
    expense_date: expense?.expense_date || todayIso(),
    category: expense?.category || 'fuel',
    amount: expense?.amount ? String(Math.round(Number(expense.amount))) : '',
    description: expense?.description || '',
  }));
  const [error, setError] = useState('');
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  async function submit(event) {
    event.preventDefault();
    if (!isValidIso(form.expense_date)) { setError('تاریخ هزینه معتبر نیست.'); return; }
    if (!(toAmount(form.amount) > 0)) { setError('مبلغ هزینه را وارد کن.'); return; }
    setError('');
    // اصلاح باگ قدیمی: ویرایش، ستون‌های کیلومتر (odometer_km / next_service_km) را null می‌کرد.
    // حالا این ستون‌ها اصلاً ارسال نمی‌شوند و مقدار قبلی‌شان دست‌نخورده می‌ماند.
    await onSave({
      expense_date: form.expense_date,
      category: form.category,
      amount: toAmount(form.amount),
      description: form.description.trim(),
    }, expense?.id);
  }

  return (
    <Sheet
      title={editing ? 'ویرایش هزینه' : 'هزینهٔ جدید موتور'}
      onClose={onClose}
      footer={<button type="submit" form="expense-form" className="btn btn-primary grow" disabled={busy}>{busy ? 'در حال ذخیره…' : editing ? 'ذخیرهٔ تغییرات' : 'ذخیرهٔ هزینه'}</button>}
    >
      <form id="expense-form" className="form" onSubmit={submit}>
        <Field label="دسته‌بندی" as="div">
          <Segmented label="دستهٔ هزینه" value={form.category} onChange={(v) => set({ category: v })}
            options={Object.entries(EXPENSE_CATEGORIES).map(([value, label]) => ({ value, label }))} />
        </Field>
        <Field label="مبلغ"><MoneyInput value={form.amount} required autoFocus={!editing} onChange={(v) => set({ amount: v })} /></Field>
        <Field label="تاریخ" as="div">
          <JalaliDateInput label="تاریخ هزینه (شمسی)" value={form.expense_date} required quick onChange={(v) => set({ expense_date: v })} />
        </Field>
        <Field label="شرح (اختیاری)"><input value={form.description} placeholder="مثلاً روغن موتور" onChange={(e) => set({ description: e.target.value })} /></Field>
        {error && <p className="field-error" role="alert">{error}</p>}
      </form>
    </Sheet>
  );
}
