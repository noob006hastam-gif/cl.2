// تنظیمات برنامه: روی دستگاه (localStorage) و با حساب (user_metadata در Supabase) نگه‌داری می‌شود.
// ذخیره در حساب باعث می‌شود با حذف و نصب دوبارهٔ APK، یا باز کردن در مرورگر، تنظیمات برنگردند.
// جدول یا migration جدیدی لازم نیست.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../supabase';
import { setDayStartHour } from './jalali';
import { setHapticsEnabled } from './native';
import { DEFAULTS, TEXT_SCALE, loadLocal, sanitize, saveLocal } from './settingsModel';

export { DEFAULTS, SETTINGS_KEY, TEXT_SCALE, sanitize } from './settingsModel';

/** اثرهای جانبی تنظیمات روی صفحه و ماژول‌ها (تم جداگانه در useTheme اعمال می‌شود) */
export function applySettings(settings) {
  const root = document.documentElement;
  root.dataset.accent = settings.accent;
  root.style.setProperty('--text-scale', String(TEXT_SCALE[settings.textSize]));
  setDayStartHour(settings.dayStartHour);
  setHapticsEnabled(settings.haptics);
}

export const SettingsContext = createContext({ settings: DEFAULTS, update: () => {}, reset: () => {}, sync: 'idle' });
export const useSettings = () => useContext(SettingsContext);

/** وضعیت تنظیمات + همگام‌سازی با حساب. جدیدترین نسخه (محلی یا حساب) برنده است. */
export function useSettingsState(user) {
  const userRef = useRef(user);
  userRef.current = user;
  const cloud = user?.user_metadata?.settings ?? null;

  const [settings, setSettings] = useState(() => {
    const local = loadLocal();
    const remote = cloud ? sanitize(cloud) : null;
    const chosen = remote && remote.updatedAt > local.updatedAt ? remote : local;
    applySettings(chosen); // پیش از اولین رندر، تا پرش ظاهری نداشته باشیم
    return chosen;
  });
  const [sync, setSync] = useState('idle'); // idle | saving | saved | error
  const pushed = useRef(cloud ? sanitize(cloud).updatedAt : 0);

  useEffect(() => {
    applySettings(settings);
    saveLocal(settings);
    if (!settings.updatedAt || settings.updatedAt <= pushed.current) return undefined;
    setSync('saving');
    const timer = setTimeout(async () => {
      try {
        const base = userRef.current?.user_metadata || {};
        const { error } = await supabase.auth.updateUser({ data: { ...base, settings } });
        if (error) throw error;
        pushed.current = settings.updatedAt;
        setSync('saved');
      } catch {
        setSync('error');
      }
    }, 900);
    return () => clearTimeout(timer);
  }, [settings]);

  const update = useCallback((patch) => {
    setSettings((current) => sanitize({ ...current, ...patch, updatedAt: Date.now() }));
  }, []);
  const reset = useCallback(() => {
    setSettings(sanitize({ ...DEFAULTS, updatedAt: Date.now() }));
  }, []);

  return { settings, update, reset, sync };
}
