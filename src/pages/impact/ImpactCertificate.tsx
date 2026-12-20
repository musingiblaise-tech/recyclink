import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { api } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { date, num, unitLabel } from '../../lib/format';
import { LogoMark } from '../../components/Brand';
import { ErrorState, LoadingBlock } from '../../components/ui';

type Certificate = {
  id: number; holder: string; category: string; quantity: number; unit: string;
  co2eKg: number | null; period: string; method: string; issuedAt: string;
  verification: string; note: string;
};

const CATEGORY: Record<string, string> = {
  plastics: 'Plastics', paper: 'Paper and cardboard', metals: 'Metals', glass: 'Glass',
  textiles: 'Textiles and clothing', ewaste: 'Electronic waste', organic: 'Organic materials',
  'recycled-products': 'Recycled products', furniture: 'Furniture', packaging: 'Packaging',
};

export default function ImpactCertificate() {
  const { publicId } = useParams();
  const { t } = useI18n();
  const [cert, setCert] = useState<Certificate | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ certificate: Certificate }>(`/impact/certificate/${publicId}`)
      .then((res) => setCert(res.certificate))
      .catch((err) => setError(err.message));
  }, [publicId]);

  if (error) return <div className="container-page py-16"><ErrorState message={error} /></div>;
  if (!cert) return <div className="container-page py-16"><LoadingBlock /></div>;

  return (
    <div className="bg-sand py-10 print:bg-white print:py-0">
      <div className="container-page">
        <div className="mb-4 flex items-center justify-between print:hidden">
          <Link to="/impact" className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-ink-2 hover:text-brand-700">
            <ArrowLeft size={13} className="flip-x" /> {t('nav.impact')}
          </Link>
          <button type="button" onClick={() => window.print()} className="btn btn-outline btn-sm">
            <Printer size={13} /> Print or save as PDF
          </button>
        </div>

        <article className="mx-auto max-w-[760px] border border-line bg-white px-10 py-12 print:max-w-none print:border-0 print:px-0 print:py-0">
          <header className="flex items-start justify-between gap-6 border-b border-line pb-6">
            <div className="flex items-center gap-3">
              <LogoMark size={38} />
              <div>
                <p className="font-display text-[19px] font-extrabold tracking-[0.08em]">SUKURA</p>
                <p className="text-[10.5px] uppercase tracking-[0.14em] text-muted">Circular economy platform</p>
              </div>
            </div>
            <div className="text-end">
              <p className="text-[10px] uppercase tracking-[0.12em] text-muted">Certificate</p>
              <p className="num text-[12px] font-semibold">IMP-{String(cert.id).padStart(5, '0')}</p>
            </div>
          </header>

          <h1 className="mt-8 font-display text-[26px] font-extrabold leading-tight">
            Verified material recovery
          </h1>
          <p className="mt-2 max-w-[52ch] text-[13px] leading-relaxed text-ink-2">
            This certifies that the activity below was recorded on SUKURA, reviewed against the underlying
            transaction and verified by platform administration.
          </p>

          <dl className="mt-8 grid grid-cols-2 gap-x-8 gap-y-5 border-y border-line py-6">
            <div>
              <dt className="text-[10px] uppercase tracking-[0.1em] text-muted">Holder</dt>
              <dd className="mt-1 text-[14px] font-semibold">{cert.holder}</dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.1em] text-muted">Material</dt>
              <dd className="mt-1 text-[14px] font-semibold">{CATEGORY[cert.category] || cert.category}</dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.1em] text-muted">Recovered</dt>
              <dd className="mt-1 text-[22px] font-bold num">{num(cert.quantity)} <span className="text-[13px] font-medium text-muted">{unitLabel(cert.unit, cert.quantity)}</span></dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.1em] text-muted">CO₂e avoided (estimate)</dt>
              <dd className="mt-1 text-[22px] font-bold num">{cert.co2eKg == null ? '—' : num(cert.co2eKg)} <span className="text-[13px] font-medium text-muted">kg</span></dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.1em] text-muted">Reporting period</dt>
              <dd className="mt-1 text-[12.5px]">{cert.period}</dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.1em] text-muted">Verified</dt>
              <dd className="mt-1 text-[12.5px]">{date(cert.issuedAt)} · {cert.verification}</dd>
            </div>
          </dl>

          <div className="mt-6 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">Method</p>
            <p className="text-[11.5px] leading-relaxed text-ink-2">{cert.method}</p>
            <p className="text-[11px] leading-relaxed text-muted">{cert.note}</p>
          </div>

          <footer className="mt-10 flex items-end justify-between gap-6 border-t border-line pt-5">
            <div>
              <p className="text-[10px] uppercase tracking-[0.1em] text-muted">Issued by</p>
              <p className="mt-1 text-[12px] font-semibold">SUKURA administration</p>
            </div>
            <p className="max-w-[38ch] text-end text-[9.5px] leading-relaxed text-muted">
              Verify this certificate against the transaction record in your SUKURA account. The figure is an
              estimate from recorded weight and a category factor; it is not an audited carbon credit.
            </p>
          </footer>
        </article>
      </div>
    </div>
  );
}
