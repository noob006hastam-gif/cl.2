import { useCallback, useEffect, useRef, useState } from 'react';

const THEME_KEY = 'cl-theme';
const THEME_COLORS = { dark: '#0c161c', light: '#f2f6f6' };

const systemTheme = () =>
  window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
}

/** تم روشن/تاریک؛ پیش‌فرض از تنظیم سیستم، و انتخاب کاربر ذخیره می‌شود. (روشن برای زیر نور آفتاب خواناتر است.) */
export function useTheme() {
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem(THEME_KEY) || systemTheme(); } catch { return systemTheme(); }
  });
  const chosen = useRef(false); // فقط انتخابِ صریح کاربر ذخیره می‌شود؛ بدون آن، تم از تنظیم سیستم پیروی می‌کند
  useEffect(() => {
    applyTheme(theme);
    if (chosen.current) {
      try { localStorage.setItem(THEME_KEY, theme); } catch { /* حالت خصوصی */ }
    }
  }, [theme]);
  const toggle = useCallback(() => {
    chosen.current = true;
    setTheme((current) => (current === 'dark' ? 'light' : 'dark'));
  }, []);
  return [theme, toggle];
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
