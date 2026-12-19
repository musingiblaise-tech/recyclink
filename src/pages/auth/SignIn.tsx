import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Leaf, LogIn } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { useToast } from '../../lib/toast';
import { Logo } from '../../components/Brand';
import { Field, Spinner } from '../../components/ui';

const DEMOS = [
  ['Administrator', 'admin@sukura.rw'],
  ['Material collector', 'demo@sukura.rw'],
  ['Business owner', 'owner@greencycle.rw'],
  ['Fashion designer', 'studio@nyamihanda.rw'],
  ['Buyer', 'buyer@sukura.rw'],
];

export default function SignIn() {
  const { t } = useI18n();
  const { login } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next') || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'signin' | 'forgot' | 'reset'>('signin');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  // A reset link from the email lands here as /signin?reset=<token>.
  useEffect(() => {
    const token = params.get('reset');
    if (token) { setResetToken(token); setMode('reset'); }
  }, [params]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email.trim(), password);
      navigate(next, { replace: true });
    } catch (err: any) {
      setError(err.message);
    } finally { setBusy(false); }
  };

  const requestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ message: string; resetToken?: string }>('/auth/forgot-password', { method: 'POST', body: { email } });
      setNotice(res.message);
      if (res.resetToken) { setResetToken(res.resetToken); setMode('reset'); }
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };

  const completeReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/auth/reset-password', { method: 'POST', body: { token: resetToken, password: newPassword } });
      push('Password updated. Sign in with your new password.', 'success');
      setMode('signin');
      setNewPassword('');
      setNotice(null);
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <div className="grid min-h-[calc(100vh-112px)] lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-forest-950 lg:block">
        <img src="/img/ed-warehouse.jpg" alt="" className="absolute inset-0 h-full w-full object-cover opacity-45" />
        <div className="absolute inset-0 bg-gradient-to-t from-forest-950 via-forest-950/60 to-forest-950/20" />
        <div className="relative flex h-full flex-col justify-between p-10 xl:p-14">
          <Logo light />
          <div className="max-w-md">
            <p className="font-editorial text-[30px] leading-[1.15] text-white">
              “The material was already there. What was missing was a way to find each other.”
            </p>
            <p className="mt-4 text-[12px] text-white/50">A textile recovery business in Huye, on why it listed its first bale.</p>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-white/45">
            <Leaf size={13} className="text-lime" /> Kigali · Rwanda · pilot deployment
          </div>
        </div>
      </aside>

      <div className="flex items-center justify-center bg-cream px-5 py-12">
        <div className="w-full max-w-[400px]">
          <div className="lg:hidden"><Logo /></div>
          <h1 className="mt-6 font-display text-[27px] font-extrabold tracking-[-0.025em] lg:mt-0">
            {mode === 'signin' ? t('auth.signInTitle') : mode === 'forgot' ? 'Reset your password' : 'Choose a new password'}
          </h1>
          <p className="mt-1.5 text-[13px] text-muted">
            {mode === 'signin' ? t('auth.signInSub') : mode === 'forgot' ? 'Enter the email on your account.' : 'Paste the reset token and choose a new password.'}
          </p>

          {error && <div role="alert" className="mt-4 rounded-[6px] border border-[#f0c9c5] bg-[#fdf3f2] px-3 py-2.5 text-[12px] text-[#8f1d17]">{error}</div>}
          {notice && <div className="mt-4 rounded-[6px] border border-line bg-white px-3 py-2.5 text-[11.5px] text-ink-2">{notice}</div>}

          {mode === 'signin' && (
            <form onSubmit={submit} className="mt-6 space-y-4">
              <Field label={t('common.email')} htmlFor="email" required>
                <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" required />
              </Field>
              <Field label={t('common.password')} htmlFor="password" required>
                <div className="relative">
                  <input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="input pe-10" required />
                  <button type="button" onClick={() => setShow((v) => !v)} className="absolute end-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-muted hover:text-ink" aria-label={show ? 'Hide password' : 'Show password'}>
                    {show ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </Field>
              <div className="flex items-center justify-between">
                <button type="button" onClick={() => { setMode('forgot'); setError(null); }} className="text-[11.5px] font-medium text-brand-700 hover:underline">{t('auth.forgot')}</button>
                <Link to="/register" className="text-[11.5px] text-muted hover:text-ink">{t('auth.noAccount')} <span className="font-semibold text-brand-700">{t('actions.register')}</span></Link>
              </div>
              <button type="submit" className="btn btn-primary w-full" disabled={busy}>
                {busy ? <Spinner size={14} /> : <LogIn size={15} />} {t('actions.signIn')}
              </button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={requestReset} className="mt-6 space-y-4">
              <Field label={t('common.email')} required>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" required />
              </Field>
              <button type="submit" className="btn btn-primary w-full" disabled={busy}>{busy ? <Spinner size={14} /> : <KeyRound size={15} />} Send reset link</button>
              <button type="button" onClick={() => { setMode('reset'); setError(null); }} className="text-[11.5px] font-medium text-brand-700 hover:underline">I already have a link</button>
              <button type="button" onClick={() => { setMode('signin'); setError(null); }} className="btn btn-quiet w-full">Back to sign in</button>
            </form>
          )}

          {mode === 'reset' && (
            <form onSubmit={completeReset} className="mt-6 space-y-4">
              <Field label="Reset link or token" hint="Open the link from the email, or paste the token it contains." required>
                <input value={resetToken} onChange={(e) => setResetToken(e.target.value.replace(/^.*reset=/, ''))} className="input font-mono text-[11.5px]" required />
              </Field>
              <Field label="New password" hint={t('auth.passwordHint')} required>
                <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="input" minLength={8} required />
              </Field>
              <button type="submit" className="btn btn-primary w-full" disabled={busy}>{busy ? <Spinner size={14} /> : 'Update password'}</button>
              <button type="button" onClick={() => { setMode('signin'); setError(null); setNotice(null); }} className="btn btn-quiet w-full">Back to sign in</button>
            </form>
          )}

          <div className="mt-8 rounded-[8px] border border-line bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{t('auth.demoTitle')}</p>
            <p className="mt-1 text-[10.5px] leading-relaxed text-muted">{t('auth.demoNote')}</p>
            <div className="mt-2 grid gap-1">
              {DEMOS.map(([role, address]) => (
                <button key={address} type="button" onClick={() => { setEmail(address); setPassword('Sukura2026!'); }} className="flex items-center justify-between rounded px-2 py-1.5 text-start hover:bg-cream">
                  <span className="text-[11.5px] text-ink-2">{role}</span>
                  <span className="font-mono text-[10.5px] text-muted">{address}</span>
                </button>
              ))}
            </div>
            <p className="mt-2 border-t border-line pt-2 text-[10px] text-muted">Password for all seeded accounts: <span className="font-mono">Sukura2026!</span></p>
          </div>
        </div>
      </div>
    </div>
  );
}
