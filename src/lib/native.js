// پل به قابلیت‌های بومی اندروید (فقط داخل APK فعال است).
// فقط از @capacitor/core استفاده می‌کنیم؛ خودِ افزونه‌ها (app / filesystem / share) را Workflow ساخت APK
// نصب و با «cap sync» به پروژهٔ اندروید اضافه می‌کند. به همین خاطر نسخهٔ وب و package-lock.json دست‌نخورده می‌مانند.
import { Capacitor, registerPlugin } from '@capacitor/core';

export const isNativeApp = () => {
  try { return Capacitor.isNativePlatform(); } catch { return false; }
};

export const AppPlugin = registerPlugin('App');
export const FilesystemPlugin = registerPlugin('Filesystem');
export const SharePlugin = registerPlugin('Share');

const HapticsPlugin = registerPlugin('Haptics');
const StatusBarPlugin = registerPlugin('StatusBar');

const quiet = (promise) => Promise.resolve(promise).catch(() => {});

let hapticsEnabled = true;
export const setHapticsEnabled = (on) => { hapticsEnabled = Boolean(on); };

/** لرزش سبک؛ فقط در APK. نوع: light | medium | success | warning | error */
export function haptic(kind = 'light') {
  if (!hapticsEnabled || !isNativeApp()) return;
  try {
    if (kind === 'light' || kind === 'medium') quiet(HapticsPlugin.impact({ style: kind === 'light' ? 'LIGHT' : 'MEDIUM' }));
    else quiet(HapticsPlugin.notification({ type: kind.toUpperCase() }));
  } catch { /* افزونه نصب نیست */ }
}

/** رنگ آیکن‌های نوار وضعیت را با تم هماهنگ می‌کند (DARK = آیکن روشن برای پس‌زمینهٔ تیره) */
export function syncStatusBar(theme) {
  if (!isNativeApp()) return;
  try { quiet(StatusBarPlugin.setStyle({ style: theme === 'dark' ? 'DARK' : 'LIGHT' })); } catch { /* افزونه نصب نیست */ }
}
