import { PasswordInput } from '../../components/ui';
import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { useToast } from '../../lib/toast';
import { AccountShell } from '../../components/AccountShell';
import { Field, Spinner } from '../../components/ui';

export default function Settings() {
  const { user, setUser } = useAuth();
  const { t, lang, setLang } = useI18n();
  const { push } = useToast();
  const [countries, setCountries] = useState<{ code: string; name: string }[]>([]);
  const [profile, setProfile] = useState({ name: '', bio: '', phone: '', country: 'RW', language: 'en' });
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [pwBusy, setPwBusy] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);

  useEffect(() => {
    api<{ countries: { code: string; name: string }[] }>('/countries').then((res) => setCountries(res.countries)).catch(() => {});
  }, []);

  useEffect(() => {
    if (user) setProfile({ name: user.name, bio: user.bio || '', phone: user.phone || '', country: user.country, language: user.language });
  }, [user]);

  const resendVerification = async () => {
    setVerifyBusy(true);
    try {
      const res = await api<{ message: string }>('/auth/resend-verification', { method: 'POST' });
      push(res.message, 'success');
    } catch (err: any) { push(err.message, 'error'); } finally { setVerifyBusy(false); }
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<{ user: any }>('/auth/me', { method: 'PATCH', body: profile });
      setUser(res.user);
      setLang(res.user.language as any);
      push('Profile updated.', 'success');
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.newPassword !== pw.confirm) { push('The new passwords do not match.', 'error'); return; }
    setPwBusy(true);
    try {
      await api('/auth/change-password', { method: 'POST', body: { currentPassword: pw.currentPassword, newPassword: pw.newPassword } });
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      push('Password changed.', 'success');
    } catch (err: any) { push(err.message, 'error'); } finally { setPwBusy(false); }
  };

  return (
    <AccountShell title="Settings" sub="Your profile, language and account security.">
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <form onSubmit={saveProfile} className="rounded-[7px] border border-line bg-white p-5">
          <h2 className="font-display text-[14px] font-bold">Profile</h2>
          <p className="mt-0.5 text-[11px] text-muted">This is what buyers and sellers see when you contact them.</p>
          <div className="mt-4 space-y-4">
            <Field label={t('common.name')} required>
              <input value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} className="input" required />
            </Field>
            <Field
              label={t('common.email')}
              hint={user?.emailVerified
                ? 'Confirmed. Contact support to change the email on your account.'
                : 'Not confirmed yet. Confirm it so password reset and enquiry replies can reach you.'}
            >
              <div className="flex gap-2">
                <input value={user?.email || ''} className="input bg-cream" disabled />
                {user && !user.emailVerified && (
                  <button type="button" onClick={resendVerification} disabled={verifyBusy} className="btn btn-quiet btn-sm shrink-0 border border-line">
                    {verifyBusy ? <Spinner size={12} /> : 'Resend'}
                  </button>
                )}
              </div>
            </Field>
            <Field label={t('common.phone')}>
              <input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} className="input" placeholder="+250 …" />
            </Field>
            <Field label="About you" hint="What you collect, process or sell.">
              <textarea value={profile.bio} onChange={(e) => setProfile({ ...profile, bio: e.target.value })} rows={3} className="textarea" maxLength={600} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('auth.country')}>
                <select value={profile.country} onChange={(e) => setProfile({ ...profile, country: e.target.value })} className="select">
                  {(countries.length ? countries : [{ code: 'RW', name: 'Rwanda' }]).map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                </select>
              </Field>
              <Field label={t('auth.language')}>
                <select value={profile.language} onChange={(e) => setProfile({ ...profile, language: e.target.value })} className="select">
                  <option value="en">English</option><option value="rw">Ikinyarwanda</option><option value="fr">Français</option><option value="sw">Kiswahili</option><option value="ar">العربية</option>
                </select>
              </Field>
            </div>
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
            <p className="text-[10.5px] text-muted">Interface language: <span className="font-semibold text-ink-2">{lang.toUpperCase()}</span></p>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? <Spinner size={13} /> : null} {t('common.save')}</button>
          </div>
        </form>

        <div className="space-y-5">
          <form onSubmit={changePassword} className="rounded-[7px] border border-line bg-white p-5">
            <h2 className="font-display text-[14px] font-bold">Password</h2>
            <p className="mt-0.5 text-[11px] text-muted">Use at least 8 characters.</p>
            <div className="mt-3 space-y-3">
              <Field label="Current password" required>
                <PasswordInput autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} className="" required />
              </Field>
              <Field label="New password" required>
                <PasswordInput autoComplete="new-password" minLength={8} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} className="" required />
              </Field>
              <Field label="Confirm new password" required>
                <PasswordInput autoComplete="new-password" minLength={8} value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} className="" required />
              </Field>
            </div>
            <button type="submit" className="btn btn-outline btn-sm mt-4 w-full justify-center" disabled={pwBusy}>{pwBusy ? <Spinner size={13} /> : null} Change password</button>
          </form>

          <div className="rounded-[7px] border border-line bg-white p-5">
            <h2 className="font-display text-[14px] font-bold">Account</h2>
            <dl className="mt-3 space-y-2 text-[11.5px]">
              <div className="flex justify-between"><dt className="text-muted">Account type</dt><dd className="capitalize">{user?.accountType}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Member since</dt><dd>{user ? new Date(user.createdAt).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Email verified</dt><dd>{user?.emailVerified ? 'Yes' : 'No'}</dd></div>
              {user?.business && <div className="flex justify-between"><dt className="text-muted">Business</dt><dd>{user.business.name}</dd></div>}
            </dl>
            {user?.business && (
              <p className="mt-3 rounded-[5px] bg-cream p-2.5 text-[10.5px] leading-relaxed text-muted">
                To change business details or submit verification documents, open your business workspace.
              </p>
            )}
          </div>
        </div>
      </div>
    </AccountShell>
  );
}
