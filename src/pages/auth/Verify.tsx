import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, MailX } from 'lucide-react';
import { api } from '../../lib/api';
import { Spinner } from '../../components/ui';

type State = { kind: 'checking' } | { kind: 'ok' } | { kind: 'failed'; message: string };

export default function Verify() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [state, setState] = useState<State>({ kind: 'checking' });
  const sent = useRef(false);

  useEffect(() => {
    // React 18 mounts twice in development; confirming a token twice would fail
    // the second call and show an error for a link that actually worked.
    if (sent.current) return;
    sent.current = true;
    if (!token) {
      setState({ kind: 'failed', message: 'This confirmation link is missing its code.' });
      return;
    }
    api('/auth/verify-email', { method: 'POST', body: { token } })
      .then(() => setState({ kind: 'ok' }))
      .catch((err: any) => setState({ kind: 'failed', message: err.message }));
  }, [token]);

  return (
    <div className="flex items-center justify-center bg-cream px-4 py-16 sm:py-20">
      <div className="w-full max-w-[420px] rounded-[7px] border border-line bg-white p-6">
        <div>
          {state.kind === 'checking' && (
            <div className="flex items-center gap-2 text-[13px] text-muted"><Spinner size={16} /> Confirming your address…</div>
          )}

          {state.kind === 'ok' && (
            <>
              <p className="flex items-center gap-2 font-display text-[18px] font-bold text-ink">
                <CheckCircle2 size={19} className="text-brand-700" /> Address confirmed
              </p>
              <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
                Password reset and enquiry replies will now reach this address. Nothing else changes on your account.
              </p>
              <div className="mt-5 flex gap-2">
                <Link to="/dashboard" className="btn btn-primary btn-sm justify-center">Go to dashboard</Link>
                <Link to="/marketplace" className="btn btn-quiet btn-sm justify-center border border-line">Browse materials</Link>
              </div>
            </>
          )}

          {state.kind === 'failed' && (
            <>
              <p className="flex items-center gap-2 font-display text-[18px] font-bold text-ink">
                <MailX size={19} className="text-[#b3261e]" /> Link not confirmed
              </p>
              <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{state.message}</p>
              <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
                Sign in and open Settings → Email to ask for a new link. Links work once and expire after 48 hours.
              </p>
              <div className="mt-5 flex gap-2">
                <Link to="/signin" className="btn btn-primary btn-sm justify-center">Sign in</Link>
                <Link to="/contact" className="btn btn-quiet btn-sm justify-center border border-line">Contact support</Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
