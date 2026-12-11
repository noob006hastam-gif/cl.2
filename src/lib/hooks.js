import { useCallback, useEffect, useState } from 'react';
import { syncStatusBar } from './native';

const THEME_COLORS = { dark: '#0a1419', light: '#f2f6f6' };

const systemTheme = () =>
  window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
  syncStatusBar(theme);
}

/**
 * تم: «auto» از تنظیم سیستم پیروی می‌کند (و با تغییر آن عوض می‌شود)، یا ثابت روشن/تاریک.
 * خروجی: [تم اعمال‌شده، تابع جابه‌جایی روشن/تاریک]. (روشن برای زیر نور آفتاب خواناتر است.)
 */
export function useTheme(preference, setPreference) {
  const [system, setSystem] = useState(systemTheme);
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-color-scheme: light)');
    if (!query) return undefined;
    const onChange = () => setSystem(query.matches ? 'light' : 'dark');
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, []);
  const resolved = preference === 'auto' ? system : preference;
  useEffect(() => { applyTheme(resolved); }, [resolved]);
  const toggle = useCallback(() => setPreference(resolved === 'dark' ? 'light' : 'dark'), [resolved, setPreference]);
  return [resolved, toggle];
}

/** بستن منو با کلیک بیرون یا Escape */
export function useDismiss(ref, open, onClose) {
  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => { if (ref.current && !ref.current.contains(event.target)) onClose(); };
    const onKey = (event) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [ref, open, onClose]);
}

let lockCount = 0;

/** قفل اسکرول صفحه‌ی پشت دیالوگ (شمارنده‌دار: وقتی دو دیالوگ هم‌زمان باز است، با بستن یکی قفل نمی‌پرد) */
export function useBodyLock(active) {
  useEffect(() => {
    if (!active) return undefined;
    lockCount += 1;
    document.body.classList.add('scroll-locked');
    return () => {
      lockCount -= 1;
      if (lockCount <= 0) { lockCount = 0; document.body.classList.remove('scroll-locked'); }
    };
  }, [active]);
}

/** با اسکرول به پایین true می‌شود (دکمهٔ شناور جمع می‌شود)، با اسکرول به بالا یا نزدیک بالای صفحه false */
export function useScrollCompact(enabled = true) {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    if (!enabled) { setCompact(false); return undefined; }
    let last = window.scrollY;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        const dy = y - last;
        if (y < 60) setCompact(false);
        else if (dy > 8) setCompact(true);
        else if (dy < -8) setCompact(false);
        last = y;
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [enabled]);
  return compact;
}

/** وضعیت اینترنت دستگاه */
export function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine !== false);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);
  return online;
}
