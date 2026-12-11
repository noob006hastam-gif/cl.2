import { useMemo, useState } from 'react';
import { money, pctLabel, STATUS_LABELS, toAmount } from '../lib/format';
import { useSettings } from '../lib/settings';
import { isValidIso, jalaliDate } from '../lib/jalali';
import { parseCapture } from '../lib/importer';
import { Field, Icon, JalaliDateInput, MoneyInput, Num, Segmented, Sheet, TimeInput } from './ui';

const AMOUNT_FIELDS = [
  ['invoice_amount', 'فاکتور مغازه'],
  ['cash_received', 'نقدی'],
  ['card_transfer', 'کارت‌به‌کارت'],
  ['office_pos', 'پوز دفتر'],
  ['personal_purchase', 'خرید شخصی'],
];

/** نتیجهٔ مقایسهٔ جمع‌های اعلامی دفتر با ردیف‌های فایل */
function OfficeCheck({ summary, pct }) {
  const ok = summary.fareMatches && summary.commissionMatches && summary.netMatches;
  return (
    <div className={`check-card ${ok ? 'check-ok' : 'check-bad'}`}>
      <div className="check-head">
        <Icon name={ok ? 'check' : 'alert'} size={18} />
        <strong>{summary.date ? `کنترل دفتر · ${jalaliDate(summary.date)}` : 'کنترل جمع‌های دفتر'}</strong>
      </div>
      <dl className="check-grid">
        <div><dt>جمع کرایه (دفتر)</dt><dd><Num>{money(summary.allKeraye)}</Num></dd></div>
        <div><dt>جمع ردیف‌های فایل</dt><dd><Num>{money(summary.rowsFare)}</Num></dd></div>
        {summary.officeCommission !== null && <div><dt>کمیسیون دفتر</dt><dd><Num>{money(summary.officeCommission)}</Num></dd></div>}
        {summary.peykMoney !== null && <div><dt>کارکرد (دفتر)</dt><dd><Num>{money(summary.peykMoney)}</Num></dd></div>}
        {summary.payedOfficeCommission !== null && <div><dt>کمیسیون پرداخت‌شده</dt><dd><Num>{money(summary.payedOfficeCommission)}</Num></dd></div>}
      </dl>
      {ok ? (
        <p className="check-msg">جمع کرایه، کمیسیون {pct} و کارکرد با محاسبهٔ برنامه یکی است ({summary.rowCount} سفارش).</p>
      ) : (
        <ul className="check-msg">
          {!summary.fareMatches && <li>جمع کرایهٔ ردیف‌ها با جمع اعلامی دفتر نمی‌خواند؛ احتمالاً بخشی از سفارش‌ها در فایل نیست یا دفتر اشتباه جمع زده.</li>}
          {!summary.commissionMatches && <li>کمیسیون اعلامی دفتر دقیقاً {pct} جمع کرایه نیست. (نرخ را از تنظیمات عوض کن، اگر دفتر نرخ دیگری دارد.)</li>}
          {!summary.netMatches && <li>کارکرد اعلامی دفتر برابر «کرایه − کمیسیون» نیست.</li>}
        </ul>
      )}
    </div>
  );
}

function ImportRow({ row, open, onToggleOpen, onChange }) {
  const dup = row.duplicate;
  return (
    <li className={`imp-row ${row.selected ? 'on' : ''} ${dup ? 'dup' : ''}`}>
      <div className="imp-main">
        <input type="checkbox" className="check" checked={row.selected && !dup} disabled={dup}
          aria-label={`انتخاب سفارش ${row.order_number}`} onChange={(e) => onChange({ selected: e.target.checked })} />
        <button type="button" className="imp-summary" onClick={onToggleOpen} aria-expanded={open}>
          <span className="imp-top">
            <b>#{row.order_number}</b>
            <span className="muted">{jalaliDate(row.order_date)}{row.order_time ? ` · ${row.order_time}` : ''}</span>
            {dup && <span className="badge badge-cancelled">تکراری</span>}
            {row.date_guessed && <span className="badge badge-pending">تاریخ حدسی</span>}
            {row.source_status !== '' && <span className="badge badge-muted">کد {row.source_status}</span>}
          </span>
          <span className="imp-fare"><Num>{money(toAmount(row.fare))}</Num><small>تومان</small></span>
          {row.pos_autofilled && (
            <span className="imp-hint">
              {row.invoice_from_office ? 'فاکتور (نقد دفتر)' : 'فاکتور'} <Num>{money(toAmount(row.invoice_amount))}</Num> · پوز دفتر = فاکتور + کرایه <Num>{money(toAmount(row.office_pos))}</Num>
            </span>
          )}
        </button>
      </div>
      {open && (
        <div className="imp-edit">
          <div className="form-row">
            <Field label="تاریخ" as="div"><JalaliDateInput label={`تاریخ سفارش ${row.order_number}`} value={row.order_date} onChange={(v) => onChange({ order_date: v, date_guessed: false })} /></Field>
            <Field label="ساعت (۲۴ساعته)" as="div"><TimeInput label={`ساعت سفارش ${row.order_number}`} value={row.order_time || ''} onChange={(v) => onChange({ order_time: v })} /></Field>
          </div>
          <Field label="کرایه"><MoneyInput value={row.fare} onChange={(v) => onChange({ fare: v })} /></Field>
          {AMOUNT_FIELDS.map(([key, label]) => (
            <Field key={key} label={label}><MoneyInput value={row[key]} onChange={(v) => onChange({ [key]: v })} /></Field>
          ))}
          {row.pos_autofilled && (
            <div className="imp-assist">
              <span>این سفارش فاکتور دارد؛ «فاکتور مغازه» از نقد دفتر و «پوز دفتر» = فاکتور + کرایه خودکار پر شد (معمولاً این‌طور با پوز دفتر کشیده می‌شود). اگر فرق داشت اصلاحش کن. کرایهٔ نقد یا کارت‌به‌کارت را هم خودت وارد کن.</span>
            </div>
          )}
          <Field label="وضعیت" as="div">
            <Segmented label="وضعیت" value={row.status} onChange={(v) => onChange({ status: v })}
              options={Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label, tone: value === 'settled' ? 'ok' : value === 'pending' ? 'warn' : 'danger' }))} />
          </Field>
          <Field label="یادداشت (مبدأ، مقصد، …)"><textarea rows="3" value={row.notes} onChange={(e) => onChange({ notes: e.target.value })} /></Field>
        </div>
      )}
    </li>
  );
}

export default function ImportSheet({ existingNumbers, busy, onImport, onClose }) {
  const { settings } = useSettings();
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState([]);
  const [summaries, setSummaries] = useState([]);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState(null);

  async function readFile(file) {
    if (!file) return;
    try {
      setText(await file.text());
      setFileName(`${file.name} (${Math.max(1, Math.round(file.size / 1024))} کیلوبایت)`);
      setRows([]); setSummaries([]); setError('');
    } catch { setError('خواندن فایل انجام نشد.'); }
  }

  function analyze() {
    try {
      const parsed = parseCapture(text, { commissionRate: settings.commissionRate / 100 });
      setRows(parsed.rows.map((row) => {
        const duplicate = existingNumbers.has(row.order_number);
        return { ...row, duplicate, selected: !duplicate };
      }));
      setSummaries(parsed.summaries);
      setError('');
      setOpenId(null);
    } catch (err) {
      setRows([]); setSummaries([]);
      setError(err.message || 'خواندن لاگ ناموفق بود.');
    }
  }

  const patch = (orderNumber, changes) =>
    setRows((prev) => prev.map((r) => {
      if (r.order_number !== orderNumber) return r;
      const next = { ...r, ...changes };
      // اگر پوز هنوز همان مقدار خودکار (فاکتور + کرایه) است و کاربر کرایه/فاکتور را عوض کرد، پوز هم هم‌گام می‌شود.
      const edited = 'fare' in changes || 'invoice_amount' in changes;
      if (edited && r.pos_autofilled && toAmount(r.office_pos) === toAmount(r.invoice_amount) + toAmount(r.fare)) {
        const sum = toAmount(next.invoice_amount) + toAmount(next.fare);
        next.office_pos = sum ? String(sum) : '';
      }
      return next;
    }));

  const chosen = useMemo(() => rows.filter((r) => r.selected && !r.duplicate), [rows]);
  const statusCodes = useMemo(() => {
    const map = new Map();
    for (const r of rows) if (!r.duplicate) map.set(r.source_status, (map.get(r.source_status) || 0) + 1);
    return [...map.entries()];
  }, [rows]);
  const duplicates = rows.filter((r) => r.duplicate).length;
  const guessed = chosen.filter((r) => r.date_guessed).length;
  const chosenFare = chosen.reduce((sum, r) => (r.status === 'cancelled' ? sum : sum + toAmount(r.fare)), 0);

  async function confirm() {
    if (!chosen.length) { setError('حداقل یک سفارش غیرتکراری را انتخاب کن.'); return; }
    const badDate = chosen.find((r) => !isValidIso(r.order_date));
    if (badDate) { setError(`تاریخ سفارش ${badDate.order_number} معتبر نیست.`); setOpenId(badDate.order_number); return; }
    setError('');
    // اصلاح باگ قدیمی: ساعت خالی ('') به‌جای null فرستاده می‌شد و کل ثبت گروهی را خراب می‌کرد.
    const payload = chosen.map((r) => ({
      order_number: r.order_number,
      order_date: r.order_date,
      order_time: r.order_time || null,
      fare: toAmount(r.fare),
      invoice_amount: toAmount(r.invoice_amount),
      cash_received: toAmount(r.cash_received),
      card_transfer: toAmount(r.card_transfer),
      office_pos: toAmount(r.office_pos),
      personal_purchase: toAmount(r.personal_purchase),
      status: r.status,
      notes: r.notes,
    }));
    const ok = await onImport(payload);
    if (ok) onClose();
  }

  return (
    <Sheet
      wide
      title="ورود گروهی از لاگ دفتر"
      onClose={onClose}
      footer={rows.length > 0 ? (
        <button type="button" className="btn btn-primary grow" disabled={busy || !chosen.length} onClick={confirm}>
          {busy ? 'در حال ثبت…' : `ثبت ${chosen.length} سفارش`}
        </button>
      ) : (
        <button type="button" className="btn btn-primary grow" disabled={!text.trim()} onClick={analyze}>بررسی و پیش‌نمایش</button>
      )}
    >
      <div className="form">
        {rows.length === 0 && (
          <>
            <p className="note">
              فایل خروجی PCAPdroid (HAR) را انتخاب کن، یا متن پاسخ را Paste کن. فقط بدنهٔ پاسخ‌های «AllRequest» و «GetRequest» خوانده می‌شود؛
              کوکی نشست و هدرها وارد برنامه نمی‌شوند.
            </p>
            <label className="file-pick">
              <Icon name="upload" size={20} />
              <span>{fileName || 'انتخاب فایل لاگ'}</span>
              {/* عمداً بدون accept: فایلِ بدون پسوند (مثل «tn») در انتخابگر اندروید غیرفعال می‌شد. */}
              <input type="file" onChange={(e) => readFile(e.target.files?.[0])} />
            </label>
            {fileName ? (
              <button type="button" className="btn btn-ghost" onClick={() => { setText(''); setFileName(''); }}>پاک کردن فایل</button>
            ) : (
              <Field label="یا متن لاگ را اینجا Paste کن">
                <textarea className="paste-area" dir="auto" rows="6" value={text} placeholder="{ &quot;Requests&quot;: [ … ] }" onChange={(e) => { setText(e.target.value); setError(''); }} />
              </Field>
            )}
          </>
        )}

        {error && <p className="alert alert-error" role="alert">{error}</p>}

        {rows.length > 0 && (
          <>
            {summaries.map((s, i) => <OfficeCheck key={s.date || i} summary={s} pct={pctLabel(settings.commissionRate)} />)}

            <div className="imp-stats">
              <span><b>{rows.length}</b> سفارش در فایل</span>
              {duplicates > 0 && <span className="muted">{duplicates} تکراری (قبلاً ثبت شده)</span>}
              <span>جمع کرایهٔ انتخاب‌ها: <Num>{money(chosenFare)}</Num> تومان</span>
            </div>
            {guessed > 0 && <p className="note note-warn">{guessed} سفارش تاریخ نداشت و «امروز» گذاشته شد؛ تاریخ‌شان را اصلاح کن.</p>}

            {statusCodes.length > 1 && (
              <div className="chips-row" aria-label="انتخاب بر اساس کد وضعیت دفتر">
                <span className="muted">کد وضعیت دفتر:</span>
                {statusCodes.map(([code, count]) => {
                  const group = rows.filter((r) => !r.duplicate && r.source_status === code);
                  const allOn = group.every((r) => r.selected);
                  return (
                    <button key={code} type="button" className={`chip ${allOn ? 'active' : ''}`}
                      onClick={() => setRows((prev) => prev.map((r) => (!r.duplicate && r.source_status === code ? { ...r, selected: !allOn } : r)))}>
                      کد {code || '—'} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            <div className="imp-bulk">
              <button type="button" className="text-btn" onClick={() => setRows((p) => p.map((r) => ({ ...r, selected: !r.duplicate })))}>انتخاب همه</button>
              <button type="button" className="text-btn" onClick={() => setRows((p) => p.map((r) => ({ ...r, selected: false })))}>هیچ‌کدام</button>
              <button type="button" className="text-btn" onClick={() => { setRows([]); setSummaries([]); }}>فایل دیگر</button>
            </div>

            <ul className="imp-list">
              {rows.map((row) => (
                <ImportRow key={row.order_number} row={row} open={openId === row.order_number}
                  onToggleOpen={() => setOpenId(openId === row.order_number ? null : row.order_number)}
                  onChange={(changes) => patch(row.order_number, changes)} />
              ))}
            </ul>
            <p className="note">مبلغ‌های فاکتور، نقدی، کارت و پوز را با باز کردن هر سفارش پر کن (می‌توانی بعداً هم ویرایش کنی). سفارش‌های ثبت‌شده با وضعیتی که انتخاب کرده‌ای ذخیره می‌شوند.</p>
          </>
        )}
      </div>
    </Sheet>
  );
}
