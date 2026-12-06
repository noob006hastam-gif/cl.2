// خروجی CSV، کپی/اشتراک‌گذاری متن و چاپ.

export const isNativeApp = () => Boolean(window.Capacitor?.isNativePlatform?.());

// سلولی که با = + - @ شروع شود در Excel به‌عنوان فرمول اجرا می‌شود (CSV injection).
// یادداشت‌های واردشده از لاگ دفتر ممکن است چنین چیزی داشته باشند.
const safeCell = (value) => {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

export const toCsv = (rows) => `\uFEFF${rows.map((row) => row.map(safeCell).join(',')).join('\r\n')}`;

function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;opacity:0;top:0';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    area.remove();
    return ok;
  }
}

/**
 * ذخیرهٔ CSV. در وب دانلود مستقیم؛ در APK (WebView) دانلود blob معمولاً کار نمی‌کند،
 * پس اول Share با فایل و در نبود آن کپی در کلیپ‌بورد.
 * خروجی: 'download' | 'share' | 'copied' | 'failed'
 */
export async function saveCsv(filename, rows) {
  const csv = toCsv(rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  if (!isNativeApp()) {
    downloadBlob(filename, blob);
    return 'download';
  }
  try {
    const file = new File([blob], filename, { type: 'text/csv' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: filename });
      return 'share';
    }
  } catch (err) {
    if (err?.name === 'AbortError') return 'share';
  }
  return (await copyText(csv)) ? 'copied' : 'failed';
}

/** اشتراک‌گذاری یا کپی متن خلاصه (مثلاً برای فرستادن به دفتر) */
export async function shareText(text, title = 'گزارش حساب پیک') {
  if (isNativeApp() && navigator.share) {
    try {
      await navigator.share({ title, text });
      return 'share';
    } catch (err) {
      if (err?.name === 'AbortError') return 'share';
    }
  }
  return (await copyText(text)) ? 'copied' : 'failed';
}

export const printPage = () => window.print();
