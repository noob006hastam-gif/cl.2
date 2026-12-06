import { useEffect, useState } from 'react';
import { configured, supabase } from './supabase';
import { friendlyError } from './lib/format';
import { Icon } from './components/ui';
import Dashboard from './Dashboard';

function Splash({ children }) {
  return (
    <main className="auth-screen">
      <div className="auth-card">
        <div className="logo logo-lg" aria-hidden="true">CL</div>
        {children}
      </div>
    </main>
  );
}

function NotConfigured() {
  return (
    <Splash>
      <h1>اتصال به Supabase تنظیم نشده</h1>
      <p className="muted">
        دو متغیر <code dir="ltr">VITE_SUPABASE_URL</code> و <code dir="ltr">VITE_SUPABASE_ANON_KEY</code> را تنظیم کن:
        در نسخهٔ وب، در تنظیمات Cloudflare Pages؛ در ساخت APK، در GitHub → Settings → Secrets. بعد دوباره Deploy یا Build بگیر.
      </p>
    </Splash>
  );
}

const COPY = {
  signin: { title: 'ورود به حساب', submit: 'ورود', hint: 'حساب‌وکتاب پیک موتوری' },
  signup: { title: 'ساخت حساب جدید', submit: 'ساخت حساب', hint: 'اطلاعات هر حساب از بقیه جداست' },
  forgot: { title: 'فراموشی رمز عبور', submit: 'ارسال لینک بازیابی', hint: 'لینک تغییر رمز به ایمیلت ارسال می‌شود' },
  recovery: { title: 'تعیین رمز جدید', submit: 'ذخیرهٔ رمز جدید', hint: 'یک رمز تازه برای حسابت بگذار' },
};

function AuthScreen({ initialMode = 'signin', onRecovered }) {
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null); // { type, text }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
        if (error) throw error;
        if (!data.session) setMessage({ type: 'success', text: 'حساب ساخته شد. اگر Supabase تأیید ایمیل خواسته باشد، لینک تأیید را در ایمیل بزن و بعد وارد شو.' });
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
        if (error) throw error;
        // عمداً نمی‌گوییم ایمیل وجود دارد یا نه.
        setMessage({ type: 'success', text: 'اگر این ایمیل ثبت شده باشد، لینک تغییر رمز برایش ارسال شد.' });
      } else {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        onRecovered?.();
      }
    } catch (err) {
      setMessage({ type: 'error', text: friendlyError(err, 'عملیات انجام نشد.') });
    } finally {
      setBusy(false);
    }
  }

  const copy = COPY[mode];
  const needsEmail = mode !== 'recovery';
  const needsPassword = mode !== 'forgot';

  return (
    <main className="auth-screen">
      <form className="auth-card" onSubmit={submit}>
        <div className="logo logo-lg" aria-hidden="true">CL</div>
        <h1>{copy.title}</h1>
        <p className="muted">{copy.hint}</p>

        {needsEmail && (
          <label className="field"><span className="field-label">ایمیل</span>
            <input type="email" dir="ltr" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
        )}
        {needsPassword && (
          <label className="field"><span className="field-label">{mode === 'recovery' ? 'رمز جدید' : 'رمز عبور'}</span>
            <div className="pw-wrap">
              <input type={show ? 'text' : 'password'} dir="ltr" minLength={6} required value={password}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" className="icon-btn" aria-label={show ? 'پنهان‌کردن رمز' : 'نمایش رمز'} onClick={() => setShow((v) => !v)}>
                <Icon name={show ? 'eyeOff' : 'eye'} size={18} />
              </button>
            </div>
          </label>
        )}

        {message && <p className={`alert alert-${message.type === 'error' ? 'error' : 'ok'}`} role={message.type === 'error' ? 'alert' : 'status'}>{message.text}</p>}

        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>{busy ? 'کمی صبر کن…' : copy.submit}</button>

        {mode !== 'recovery' && (
          <div className="auth-links">
            {mode === 'signin' && <button type="button" className="text-btn" onClick={() => { setMode('forgot'); setMessage(null); }}>رمزم را فراموش کرده‌ام</button>}
            <button type="button" className="text-btn" onClick={() => { setMode(mode === 'signup' ? 'signin' : mode === 'forgot' ? 'signin' : 'signup'); setMessage(null); }}>
              {mode === 'signin' ? 'حساب ندارم؛ ساخت حساب' : 'برگشت به ورود'}
            </button>
          </div>
        )}
      </form>
    </main>
  );
}

export default function App() {
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(true);
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    if (!configured) { setChecking(false); return undefined; }
    let alive = true;
    supabase.auth.getSession()
      .then(({ data }) => { if (alive) setSession(data.session); })
      .catch(() => {})
      .finally(() => { if (alive) setChecking(false); });
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
    });
    return () => { alive = false; data.subscription.unsubscribe(); };
  }, []);

  if (!configured) return <NotConfigured />;
  if (checking) return <Splash><p className="muted">در حال بررسی ورود…</p></Splash>;
  if (recovering && session) return <AuthScreen initialMode="recovery" onRecovered={() => setRecovering(false)} />;
  if (!session) return <AuthScreen />;
  return <Dashboard user={session.user} onSignOut={() => supabase.auth.signOut()} />;
}
