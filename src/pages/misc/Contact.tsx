import { useState } from 'react';
import { Mail, MapPin, MessageSquare } from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { Field, Spinner } from '../../components/ui';

export default function Contact() {
  const { push } = useToast();
  const [form, setForm] = useState({ name: '', email: '', topic: 'Marketplace', message: '' });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<{ message: string }>('/contact', { method: 'POST', body: form });
      push(res.message, 'success');
      setSent(true);
      setForm({ name: '', email: '', topic: 'Marketplace', message: '' });
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <div className="bg-cream">
      <div className="container-page grid gap-10 py-12 lg:grid-cols-[1fr_1fr]">
        <div>
          <p className="eyebrow">Contact</p>
          <h1 className="mt-2 font-display text-[clamp(26px,3vw,36px)] font-extrabold tracking-[-0.03em]">Talk to the team</h1>
          <p className="mt-3 max-w-md text-[13px] leading-relaxed text-ink-2">
            Support is staffed from Kigali on working days. Include a listing or transaction reference if your question is about a specific record.
          </p>

          <dl className="mt-7 space-y-4">
            <div className="flex gap-3 border-t border-line pt-4">
              <Mail size={16} className="mt-0.5 text-brand-700" />
              <div>
                <dt className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Email</dt>
                <dd className="mt-0.5 text-[12.5px]"><a href="mailto:hello@sukura.rw" className="hover:text-brand-700">hello@sukura.rw</a> — general</dd>
                <dd className="text-[12.5px]"><a href="mailto:support@sukura.rw" className="hover:text-brand-700">support@sukura.rw</a> — account and transactions</dd>
                <dd className="text-[12.5px]"><a href="mailto:legal@sukura.rw" className="hover:text-brand-700">legal@sukura.rw</a> — privacy and legal</dd>
              </div>
            </div>
            <div className="flex gap-3 border-t border-line pt-4">
              <MapPin size={16} className="mt-0.5 text-brand-700" />
              <div>
                <dt className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Office</dt>
                <dd className="mt-0.5 text-[12.5px]">KG 7 Avenue, Kigali, Rwanda</dd>
                <dd className="text-[11px] text-muted">Visits by appointment — the team is often at collection sites.</dd>
              </div>
            </div>
            <div className="flex gap-3 border-t border-line pt-4">
              <MessageSquare size={16} className="mt-0.5 text-brand-700" />
              <div>
                <dt className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Existing conversation?</dt>
                <dd className="mt-0.5 text-[12.5px]">Reply in your SUKURA messages so the thread stays with the listing or transaction.</dd>
              </div>
            </div>
          </dl>
        </div>

        <div className="rounded-[7px] border border-line bg-white p-5">
          {sent ? (
            <div className="py-8 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-brand-100 text-brand-700">✓</div>
              <h2 className="mt-3 font-display text-[16px] font-bold">Message recorded</h2>
              <p className="mx-auto mt-1 max-w-xs text-[12px] leading-relaxed text-muted">Support replies from the address published on this page, usually within two working days.</p>
              <button type="button" className="btn btn-outline btn-sm mt-4" onClick={() => setSent(false)}>Send another message</button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-3">
              <h2 className="font-display text-[14px] font-bold">Send a message</h2>
              <Field label="Your name" required>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input" required maxLength={120} />
              </Field>
              <Field label="Email" required>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input" required />
              </Field>
              <Field label="Topic">
                <select value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} className="select">
                  {['Marketplace', 'Account access', 'Business verification', 'Logistics', 'Report a problem', 'Partnership', 'Other'].map((t) => <option key={t}>{t}</option>)}
                </select>
              </Field>
              <Field label="Message" required hint="At least 10 characters. Add references where relevant.">
                <textarea value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} rows={5} className="textarea" required minLength={10} maxLength={4000} />
              </Field>
              <button type="submit" className="btn btn-primary w-full justify-center" disabled={busy}>{busy ? <Spinner size={14} /> : <Mail size={14} />} Send message</button>
              <p className="text-[10px] leading-relaxed text-muted">Messages are stored with your name, email and topic so support can reply. See the privacy notice for retention.</p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
