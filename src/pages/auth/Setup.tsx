import { PasswordInput } from '../../components/ui';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { Logo } from '../../components/Brand';
import { Field, Spinner } from '../../components/ui';

export default function Setup() {
  const { refresh } = useAuth();
  const { lang } = useI18n();
  const navigate = useNavigate();
  const [status, setStatus] = useState<{ needsSetup: boolean; reference: { pathways: number; categories: number } } | null>(null);
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState<string | null>(null);
  const [field, setField] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ needsSetup: boolean; reference: { pathways: number; categories: number } }>('/setup/status')
      .then(setStatus)
      .catch(() => setStatus({ needsSetup: false, reference: { pathways: 0, categories: 0 } }));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setField(null);
    if (form.password !== form.confirm) {
      setError('The two passwords do not match.');
      setField('confirm');
      return;
    }
    setBusy(true);
    try {
      await api('/setup', {
        method: 'POST',
        body: { name: form.name, email: form.email, password: form.password, language: lang },
      });
      await refresh();
      navigate('/admin', { replace: true });
    } catch (err: any) {
      setError(err.message);
      setField(err.field || null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-cream">
      <div className="container-page grid gap-10 py-12 lg:grid-cols-[minmax(0,420px)_1fr] lg:gap-16 lg:py-16">
        <div>
          <Logo />
          <p className="eyebrow mt-10">First run</p>
          <h1 className="mt-2 font-display text-[30px] font-extrabold leading-[1.08] tracking-[-0.025em]">
            Create the administrator account.
          </h1>
          <p className="mt-3 text-[13.5px] leading-relaxed text-ink-2">
            SUKURA starts empty on purpose. There are no sample accounts to delete and no shared password:
            this address becomes the platform administrator, and every later account is created by a real
            person through registration or the console.
          </p>

          {status && !status.needsSetup ? (
            <div className="mt-8 rounded-[6px] border border-line bg-white px-4 py-4">
              <p className="flex items-center gap-2 text-[13px] font-semibold"><ShieldCheck size={15} className="text-brand-700" /> Setup is already complete</p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">
                This platform has an account. If it is yours, sign in. If not, ask the administrator to create one for you.
              </p>
              <div className="mt-3 flex gap-2">
                <Link to="/signin" className="btn btn-primary btn-sm">Sign in</Link>
                <Link to="/register" className="btn btn-outline btn-sm">Create an account</Link>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-8 space-y-4">
              {error && <div role="alert" className="rounded-[6px] border border-[#f0c9c5] bg-[#fdf3f2] px-3 py-2.5 text-[12px] text-[#8f1d17]">{error}</div>}
              <Field label="Full name" htmlFor="name" required error={field === 'name' ? error || undefined : undefined}>
                <input id="name" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" required />
              </Field>
              <Field label="Email address" htmlFor="email" required error={field === 'email' ? error || undefined : undefined} hint="This is the address you will sign in with.">
                <input id="email" type="email" className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" required />
              </Field>
              <Field label="Password" htmlFor="password" required error={field === 'password' ? error || undefined : undefined} hint="At least 10 characters. Store it somewhere safe — nobody else can reset it for you on a fresh install.">
                <PasswordInput id="password" className="" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" minLength={10} required />
              </Field>
              <Field label="Repeat the password" htmlFor="confirm" required error={field === 'confirm' ? error || undefined : undefined}>
                <PasswordInput id="confirm" className="" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} autoComplete="new-password" minLength={10} required />
              </Field>
              <button type="submit" className="btn btn-primary w-full" disabled={busy || !status}>
                {busy ? <Spinner size={14} /> : <KeyRound size={15} />} Create the administrator
              </button>
              <p className="text-[11px] leading-relaxed text-muted">
                Afterwards this page refuses to run again. Sign in at any time at <Link to="/signin" className="link">/signin</Link>.
              </p>
            </form>
          )}
        </div>

        <aside className="lg:pt-16">
          <div className="rounded-[8px] border border-line bg-white">
            <div className="border-b border-line px-5 py-4">
              <h2 className="font-display text-[14px] font-bold">What is already in the database</h2>
              <p className="mt-0.5 text-[11.5px] text-muted">Reference data only. Nothing here pretends to be a person.</p>
            </div>
            <dl className="divide-y divide-line">
              {[
                ['Categories', status?.reference.categories, 'Material, product and fashion categories an administrator can extend.'],
                ['Transformation pathways', status?.reference.pathways, 'Sourced projects for the AI Transform academy.'],
                ['Accounts', 0, 'None. You are creating the first.'],
                ['Listings, businesses, reels', 0, 'None. They appear when real people publish them.'],
              ].map(([label, value, note]) => (
                <div key={String(label)} className="flex items-start justify-between gap-6 px-5 py-3.5">
                  <div>
                    <dt className="text-[12.5px] font-medium">{label}</dt>
                    <dd className="mt-0.5 text-[11px] leading-relaxed text-muted">{note}</dd>
                  </div>
                  <span className="num font-display text-[18px] font-bold">{value ?? '—'}</span>
                </div>
              ))}
            </dl>
          </div>
          <p className="mt-4 text-[11px] leading-relaxed text-muted">
            Prefer to see the platform with sample content first? Run <code className="rounded bg-sand px-1 py-0.5 font-mono text-[10.5px]">npm run reset:demo</code> on a
            development database. Those rows are flagged and can be removed later from the admin console.
          </p>
        </aside>
      </div>
    </div>
  );
}
