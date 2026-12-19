import { Link } from 'react-router-dom';
import {
  ArrowRight, BarChart3, Boxes, ClipboardCheck, Receipt, ShieldCheck, ShoppingCart, TrendingUp, Wallet,
} from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { SectionHead } from '../../components/ui';

const TOOLS = [
  [Boxes, 'Inventory', 'Record incoming and outgoing material by weight or piece, set a reorder level, and see what is running low before a buyer asks.'],
  [ShoppingCart, 'Sales', 'Record what left the yard, to whom, at what price. Revenue is calculated from your records, not typed into a summary.'],
  [ClipboardCheck, 'Purchasing', 'Keep supplier records, purchase requests and what you actually paid per kilogram.'],
  [Receipt, 'Expenses', 'Transport, labour, processing, storage and packaging — recorded by category so the margin means something.'],
  [BarChart3, 'Analytics', 'Six-month revenue and cost trend, expense breakdown, and listing performance by views.'],
  [Wallet, 'Verification', 'Submit registration documents; an administrator reviews them before any badge appears.'],
];

export default function BusinessLanding() {
  const { user } = useAuth();

  return (
    <div className="bg-cream">
      <section className="border-b border-line bg-white">
        <div className="container-page grid gap-10 py-12 lg:grid-cols-[1.1fr_1fr] lg:py-16">
          <div>
            <p className="eyebrow">SUKURA Business Tools</p>
            <h1 className="mt-2 font-display text-[clamp(28px,3.4vw,42px)] font-extrabold leading-[1.08] tracking-[-0.03em]">
              Run the yard, not a spreadsheet.
            </h1>
            <p className="mt-4 max-w-lg text-[14px] leading-relaxed text-ink-2">
              Inventory, sales, purchasing, expenses and analytics share the same records as your marketplace listings. Enter a sale once and it appears in revenue, in the listing history and in your impact record.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {user?.business ? (
                <Link to={`/business/${user.business.id}`} className="btn btn-primary">Open your dashboard <ArrowRight size={14} className="flip-x" /></Link>
              ) : (
                <Link to="/register" className="btn btn-primary">Create a business account</Link>
              )}
              <Link to="/businesses" className="btn btn-outline">Business directory</Link>
            </div>
            <p className="mt-3 text-[10.5px] text-muted">No subscription is required during the pilot. Tools are free to use.</p>
          </div>

          <div className="rounded-[8px] border border-line bg-white">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">What the workspace contains</p>
              <span className="flex gap-1"><span className="h-1.5 w-1.5 rounded-full bg-line-2" /><span className="h-1.5 w-1.5 rounded-full bg-line-2" /><span className="h-1.5 w-1.5 rounded-full bg-line-2" /></span>
            </div>
            <ul className="divide-y divide-line">
              {[
                ['Overview', 'Revenue, costs, margin, stock alerts and open offers'],
                ['Inventory', 'Items, quantities, reorder levels and movement history'],
                ['Sales & purchases', 'Recorded transactions with counterparties and prices'],
                ['Analytics', 'Six-month trend and expense breakdown'],
                ['Verification', 'Documents, review status and badge'],
              ].map(([label, note], i) => (
                <li key={label} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex h-6 w-6 items-center justify-center rounded bg-sand text-[10px] font-bold text-ink-2 num">{i + 1}</span>
                  <div>
                    <p className="text-[12px] font-medium">{label}</p>
                    <p className="text-[10.5px] text-muted">{note}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="bg-white py-14">
        <div className="container-page">
          <SectionHead align="start" eyebrow="Modules" title="Built for the way material actually moves" sub="Each module writes to the same database, so the numbers agree with each other." />
          <div className="mt-8 grid gap-x-10 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
            {TOOLS.map(([Icon, title, body]) => {
              const I = Icon as typeof Boxes;
              return (
                <div key={String(title)} className="border-t border-line pt-4">
                  <I size={18} className="text-brand-700" />
                  <h3 className="mt-2 font-display text-[15px] font-bold">{title as string}</h3>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{body as string}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-sand py-14">
        <div className="container-page">
          <h2 className="font-display text-[22px] font-extrabold tracking-[-0.02em]">One record, six places</h2>
          <p className="mt-1.5 max-w-xl text-[12.5px] text-muted">A single sale updates the numbers below. Nothing is entered twice.</p>
          <div className="mt-6 flex flex-wrap items-center gap-2 text-[11.5px]">
            {['Inventory movement', 'Sale record', 'Revenue', 'Listing history', 'Impact record', 'Analytics'].map((step, i, arr) => (
              <span key={step} className="flex items-center gap-2">
                <span className="rounded-[4px] border border-line bg-white px-2.5 py-1.5 font-medium text-ink-2">{step}</span>
                {i < arr.length - 1 && <ArrowRight size={13} className="text-muted flip-x" />}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section id="verification" className="bg-white py-14">
        <div className="container-page grid gap-10 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <span className="rule-label start-only">Verification</span>
            <h2 className="mt-3 font-display text-[26px] font-extrabold tracking-[-0.025em]">A badge should mean something</h2>
            <p className="mt-3 max-w-md text-[13px] leading-relaxed text-muted">
              SUKURA does not sell verification. A business submits its registration certificate and a utility bill or lease for its premises. An administrator checks the documents against the profile, then approves or rejects the request with a written reason.
            </p>
            <div className="mt-5 flex items-start gap-2.5 rounded-[6px] border border-line bg-cream p-3 text-[11.5px] leading-relaxed text-ink-2">
              <ShieldCheck size={16} className="mt-0.5 shrink-0 text-brand-700" />
              <p>Verified means the documents were reviewed. It is not a guarantee of material quality, solvency or legal compliance.</p>
            </div>
          </div>
          <ol className="space-y-3">
            {[
              ['Submit', 'Registration certificate, premises document and a contact who can confirm the details.'],
              ['Review', 'An administrator compares the documents with the public profile and may ask for clarification.'],
              ['Decision', 'Approved, rejected with a reason, or returned for more information. The decision is logged.'],
            ].map(([title, body], i) => (
              <li key={title} className="flex gap-3 rounded-[6px] border border-line p-3.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest-900 text-[10px] font-bold text-white num">{i + 1}</span>
                <div>
                  <p className="text-[12.5px] font-semibold">{title}</p>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="bg-forest-900 py-12 text-white">
        <div className="container-page flex flex-wrap items-center justify-between gap-5">
          <div>
            <h2 className="font-display text-[22px] font-extrabold tracking-[-0.02em]">Already registered on SUKURA?</h2>
            <p className="mt-1 text-[12.5px] text-white/60">Open your workspace, or create a business profile from your account.</p>
          </div>
          <div className="flex gap-2">
            {user?.business
              ? <Link to={`/business/${user.business.id}`} className="btn btn-white btn-sm">Open dashboard</Link>
              : <Link to="/dashboard" className="btn btn-white btn-sm">Go to my account</Link>}
            <Link to="/businesses" className="btn btn-ghost-light btn-sm">Browse businesses</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
