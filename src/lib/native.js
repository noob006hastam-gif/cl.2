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
