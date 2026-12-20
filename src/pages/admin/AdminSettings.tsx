import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { AdminCard, AdminPage } from './AdminLayout';
import { Field, LoadingBlock, Modal, Spinner } from '../../components/ui';

export default function AdminSettings() {
  const { push } = useToast();
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [demo, setDemo] = useState<{ listings: number; businesses: number; reels: number; designers: number; note: string } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [purgeOpen, setPurgeOpen] = useState(false);

  const load = () => {
    api<{ settings: Record<string, unknown> }>('/admin/settings').then((res) => setSettings(res.settings)).catch(() => setSettings({}));
    api('/admin/demo-data').then((res: any) => setDemo(res)).catch(() => {});
  };
  useEffect(load, []);

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      let value: unknown;
      try { value = JSON.parse(draft); } catch { throw new Error('That is not valid JSON.'); }
      await api('/admin/settings', { method: 'PUT', body: { key: editing, value } });
      push('Setting saved.', 'success');
      setEditing(null); load();
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  const purge = async () => {
    setBusy(true);
    try {
      const res = await api<{ removed: number }>('/admin/demo-data', { method: 'DELETE' });
      push(`Demonstration records removed. ${res.removed} accounts deleted.`, 'success');
      setPurgeOpen(false); load();
    } catch (err: any) { push(err.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <AdminPage title="Settings" sub="Configuration values are stored as JSON. Changes apply immediately and are written to the audit log.">
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <AdminCard title="System settings">
          {!settings ? <LoadingBlock /> : (
            <ul className="divide-y divide-line">
              {Object.entries(settings).map(([key, value]) => (
                <li key={key} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] font-medium">{key}</p>
                      <pre className="mt-1 max-h-[80px] overflow-auto whitespace-pre-wrap break-all rounded bg-cream px-2 py-1.5 font-mono text-[9.5px] leading-relaxed text-ink-2">{JSON.stringify(value, null, 2)}</pre>
                    </div>
                    <button type="button" className="btn btn-quiet btn-sm shrink-0 border border-line" onClick={() => { setEditing(key); setDraft(JSON.stringify(value, null, 2)); }}>Edit</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </AdminCard>

        <div className="space-y-4">
          <AdminCard title="Demonstration data">
            <div className="p-4">
              <p className="text-[11.5px] leading-relaxed text-ink-2">Seeded accounts, listings, reels and designers are flagged in the database and labelled in the interface. Purging removes them so the platform starts clean for real users.</p>
              {demo && (
                <dl className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded border border-line px-2.5 py-1.5"><dt className="text-[9px] uppercase tracking-wide text-muted">Listings</dt><dd className="font-semibold num">{demo.listings}</dd></div>
                  <div className="rounded border border-line px-2.5 py-1.5"><dt className="text-[9px] uppercase tracking-wide text-muted">Businesses</dt><dd className="font-semibold num">{demo.businesses}</dd></div>
                  <div className="rounded border border-line px-2.5 py-1.5"><dt className="text-[9px] uppercase tracking-wide text-muted">Reels</dt><dd className="font-semibold num">{demo.reels}</dd></div>
                  <div className="rounded border border-line px-2.5 py-1.5"><dt className="text-[9px] uppercase tracking-wide text-muted">Designers</dt><dd className="font-semibold num">{demo.designers}</dd></div>
                </dl>
              )}
              <button type="button" onClick={() => setPurgeOpen(true)} className="btn btn-danger btn-sm mt-3 w-full justify-center"><Trash2 size={13} /> Purge demonstration data</button>
              <p className="mt-2 text-[10px] leading-relaxed text-muted">This also removes the seeded demo accounts. Take a database backup first.</p>
            </div>
          </AdminCard>

          <AdminCard title="Deployment">
            <ul className="divide-y divide-line text-[11px]">
              {[
                ['Database', 'SQLite (server/data/sukura.db)'],
                ['Auth', 'Session cookie, HTTP-only'],
                ['File storage', 'Local /uploads directory'],
                ['Translation', 'MyMemory public API + glossary'],
                ['Payments', 'Record-only by default — see Payments'],
              ].map(([k, v]) => (
                <li key={k} className="flex justify-between gap-3 px-4 py-2"><span className="text-muted">{k}</span><span className="text-end font-medium">{v}</span></li>
              ))}
            </ul>
          </AdminCard>
        </div>
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={`Edit ${editing}`} footer={
        <>
          <button type="button" className="btn btn-quiet" onClick={() => setEditing(null)}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>{busy ? <Spinner size={13} /> : null} Save</button>
        </>
      }>
        <Field label="JSON value" hint="Must be valid JSON. Strings need quotes.">
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={8} className="textarea font-mono text-[11px]" spellCheck={false} />
        </Field>
      </Modal>

      <Modal open={purgeOpen} onClose={() => setPurgeOpen(false)} title="Purge demonstration data?" footer={
        <>
          <button type="button" className="btn btn-quiet" onClick={() => setPurgeOpen(false)}>Cancel</button>
          <button type="button" className="btn btn-danger" onClick={purge} disabled={busy}>{busy ? <Spinner size={13} /> : <Trash2 size={14} />} Purge</button>
        </>
      }>
        <p className="text-[12.5px] leading-relaxed text-ink-2">
          This deletes the seeded demonstration accounts and their listings, reels, businesses, designers and logistics profiles. Real accounts created through the site are kept.
        </p>
      </Modal>
    </AdminPage>
  );
}
