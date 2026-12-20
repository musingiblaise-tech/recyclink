import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, Leaf } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { useToast } from '../../lib/toast';
import { Logo } from '../../components/Brand';
import { Field, Spinner } from '../../components/ui';

const TYPES = [
  ['individual', 'Individual', 'Buy, sell and track your own activity'],
  ['collector', 'Collector', 'Register material you gather and sell it by weight'],
  ['business', 'Business', 'Inventory, sales, purchasing and a team workspace'],
  ['designer', 'Designer', 'A studio profile, collections and textile sourcing'],
  ['logistics', 'Logistics provider', 'Receive collection requests and quote for transport'],
];

export default function Register() {
  const { t } = useI18n();
  const { register } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [countries, setCountries] = useState<{ code: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [accepted, setAccepted] = useState(false);
  const [form, setForm] = useState({
    name: '', email: '', password: '', accountType: 'individual',
    country: 'RW', language: 'en', businessName: '', city: '',
  });

  useEffect(() => {
    api<{ countries: { code: string; name: string }[] }>('/countries').then((res) => setCountries(res.countries)).catch(() => {});
  }, []);

  const set = (key: keyof typeof form, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accepted) { setError('Please accept the terms to continue.'); return; }
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const res = await register(form);
      if (res.verificationTransport === 'console') {
        push('Account created. Mail is not configured here, so the confirmation link is in server/data/outbox.log.', 'success');
      } else if (res.verificationSent) {
        push(`Account created. Confirm your address from the link we sent to ${form.email}.`, 'success');
      }
      navigate(params.get('next') || '/dashboard', { replace: true });
    } catch (err: any) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.field) setErrors({ [err.field]: err.message });
      }
    } finally { setBusy(false); }
  };

  const needsBusiness = ['business', 'designer', 'logistics'].includes(form.accountType);

  return (
    <div className="grid min-h-[calc(100vh-112px)] lg:grid-cols-[1fr_1.05fr]">
      <aside className="relative hidden overflow-hidden bg-forest-950 lg:block">
        <img src="/img/ed-market.jpg" alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-t from-forest-950 via-forest-950/60 to-forest-950/20" />
        <div className="relative flex h-full flex-col justify-between p-10 xl:p-14">
          <Logo light />
          <div className="max-w-md">
            <h2 className="font-display text-[30px] font-extrabold leading-[1.12] text-white">One account. The whole chain.</h2>
            <ul className="mt-5 space-y-2.5">
              {['Publish material with the details buyers filter on', 'Receive offers and keep every message attached', 'Coordinate collection and record the outcome', 'See your own impact, with the method behind it'].map((line) => (
                <li key={line} className="flex items-start gap-2 text-[12px] text-white/70"><Check size={14} className="mt-0.5 shrink-0 text-lime" /> {line}</li>
              ))}
            </ul>
          </div>
          <p className="flex items-center gap-2 text-[11px] text-white/45"><Leaf size={13} className="text-lime" /> No listing fees during the pilot</p>
        </div>
      </aside>

      <div className="flex items-center justify-center bg-cream px-5 py-12">
        <div className="w-full max-w-[460px]">
          <div className="lg:hidden"><Logo /></div>
          <h1 className="mt-6 font-display text-[27px] font-extrabold tracking-[-0.025em] lg:mt-0">{t('auth.registerTitle')}</h1>
          <p className="mt-1.5 text-[13px] text-muted">{t('auth.registerSub')}</p>

          {error && <div role="alert" className="mt-4 rounded-[6px] border border-[#f0c9c5] bg-[#fdf3f2] px-3 py-2.5 text-[12px] text-[#8f1d17]">{error}</div>}

          <form onSubmit={submit} className="mt-6 space-y-4">
            <Field label={t('auth.accountType')} required>
              <div className="grid grid-cols-2 gap-1.5">
                {TYPES.map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => set('accountType', value)}
                    className={`rounded-[5px] border px-2.5 py-2 text-start text-[11.5px] font-medium ${form.accountType === value ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line bg-white text-ink-2 hover:border-line-2'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </Field>

            <Field label={t('auth.name')} htmlFor="reg-name" error={errors.name} required>
              <input id="reg-name" value={form.name} onChange={(e) => set('name', e.target.value)} className="input" autoComplete="name" required aria-invalid={!!errors.name} />
            </Field>
            <Field label={t('common.email')} htmlFor="reg-email" error={errors.email} required>
              <input id="reg-email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} className="input" autoComplete="email" required aria-invalid={!!errors.email} />
            </Field>
            <Field label={t('common.password')} htmlFor="reg-password" error={errors.password} hint={t('auth.passwordHint')} required>
              <input id="reg-password" type="password" value={form.password} onChange={(e) => set('password', e.target.value)} className="input" autoComplete="new-password" minLength={8} required aria-invalid={!!errors.password} />
            </Field>

            {needsBusiness && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t('auth.businessName')} htmlFor="reg-business" error={errors.businessName} required>
                  <input id="reg-business" value={form.businessName} onChange={(e) => set('businessName', e.target.value)} className="input" required aria-invalid={!!errors.businessName} />
                </Field>
                <Field label={t('auth.city')} htmlFor="reg-city">
                  <input id="reg-city" value={form.city} onChange={(e) => set('city', e.target.value)} className="input" />
                </Field>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('auth.country')}>
                <select value={form.country} onChange={(e) => set('country', e.target.value)} className="select">
                  {(countries.length ? countries : [{ code: 'RW', name: 'Rwanda' }]).map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                </select>
              </Field>
              <Field label={t('auth.language')}>
                <select value={form.language} onChange={(e) => set('language', e.target.value)} className="select">
                  <option value="en">English</option>
                  <option value="rw">Ikinyarwanda</option>
                  <option value="fr">Français</option>
                  <option value="sw">Kiswahili</option>
                  <option value="ar">العربية</option>
                </select>
              </Field>
            </div>

            <label className="flex items-start gap-2 text-[11.5px] leading-relaxed text-ink-2">
              <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5 h-3.5 w-3.5 accent-[#1a7f3c]" />
              <span>{t('auth.terms')} <Link to="/legal/terms" className="text-brand-700 hover:underline">Terms</Link> · <Link to="/legal/privacy" className="text-brand-700 hover:underline">Privacy</Link></span>
            </label>

            <button type="submit" className="btn btn-primary w-full" disabled={busy}>
              {busy ? <Spinner size={14} /> : null} {t('actions.register')} <ArrowRight size={15} className="flip-x" />
            </button>
            <p className="text-center text-[11.5px] text-muted">
              {t('auth.haveAccount')} <Link to="/signin" className="font-semibold text-brand-700 hover:underline">{t('actions.signIn')}</Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
