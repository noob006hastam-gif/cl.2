// خروجی CSV، کپی/اشتراک‌گذاری متن و چاپ.
import { FilesystemPlugin, SharePlugin, isNativeApp } from './native';

export { isNativeApp };

const isCancel = (err) => /cancel|dismiss|abort/i.test(`${err?.name || ''} ${err?.message || ''}`);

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
 * ذخیرهٔ CSV.
 *  • وب: دانلود مستقیم.
 *  • APK: فایل در حافظهٔ موقت ساخته و منوی اشتراک‌گذاری اندروید باز می‌شود (ذخیره در Files، تلگرام، …).
 *    دانلود blob داخل WebView کار نمی‌کند؛ اگر افزونه‌ها نبودند، محتوا کپی می‌شود.
 * خروجی: 'download' | 'share' | 'copied' | 'failed'
 */
export async function saveCsv(filename, rows) {
  const csv = toCsv(rows);
  if (!isNativeApp()) {
    downloadBlob(filename, new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    return 'download';
  }
  try {
    const { uri } = await FilesystemPlugin.writeFile({ path: filename, data: csv, directory: 'CACHE', encoding: 'utf8' });
    await SharePlugin.share({ title: filename, files: [uri], dialogTitle: 'ذخیره یا ارسال فایل' });
    return 'share';
  } catch (err) {
    if (isCancel(err)) return 'share';
  }
  return (await copyText(csv)) ? 'copied' : 'failed';
}

/** اشتراک‌گذاری یا کپی متن خلاصه (مثلاً برای فرستادن به دفتر) */
export async function shareText(text, title = 'گزارش حساب پیک') {
  if (isNativeApp()) {
    try {
      await SharePlugin.share({ title, text, dialogTitle: 'ارسال گزارش' });
      return 'share';
    } catch (err) {
      if (isCancel(err)) return 'share';
    }
  }
  return (await copyText(text)) ? 'copied' : 'failed';
}

export const printPage = () => window.print();
