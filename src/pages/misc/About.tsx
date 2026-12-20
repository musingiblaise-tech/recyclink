import { Link } from 'react-router-dom';
import { ArrowRight, CircleDot, Leaf, ShieldCheck, Users } from 'lucide-react';
import { SectionHead } from '../../components/ui';

export default function About() {
  return (
    <div className="bg-cream">
      <section className="border-b border-line bg-white">
        <div className="container-page grid gap-10 py-12 lg:grid-cols-[1.15fr_1fr] lg:py-16">
          <div>
            <p className="eyebrow">About SUKURA</p>
            <h1 className="mt-2 font-display text-[clamp(28px,3.4vw,42px)] font-extrabold leading-[1.06] tracking-[-0.03em]">
              The material is already here.<br />The connection is missing.
            </h1>
            <div className="mt-5 space-y-3 text-[13.5px] leading-[1.8] text-ink-2">
              <p>
                In Kigali, a hotel discards clean PET bottles every morning. Two kilometres away, a recycler runs below capacity because collection is unreliable. Neither party has a practical way to find the other, agree a grade, and move the load.
              </p>
              <p>
                SUKURA is built around that gap. It is a marketplace, but also the record of what was agreed, who collected it, and what it weighed. Those records are what make the material bankable — for the collector, the recycler and the buyer.
              </p>
              <p>
                The platform starts in Rwanda because that is where the team can verify how the market actually behaves. The architecture supports other countries; the data does not pretend they are already connected.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link to="/marketplace" className="btn btn-primary">See what is listed <ArrowRight size={14} className="flip-x" /></Link>
              <Link to="/how-it-works" className="btn btn-outline">How it works</Link>
            </div>
          </div>
          <figure className="overflow-hidden rounded-[6px] border border-line bg-white">
            <img src="/img/plastic-bales.jpg" alt="Baled plastic bottles at a recovery facility" className="aspect-[4/3] w-full object-cover" />
            <figcaption className="border-t border-line px-3 py-2 text-[10px] leading-relaxed text-muted">
              Baled PET awaiting transport. The bale weight, grade and collection point are the three facts a buyer needs before quoting.
            </figcaption>
          </figure>
        </div>
      </section>

      <section className="bg-white py-14">
        <div className="container-page">
          <SectionHead align="start" eyebrow="What we hold ourselves to" title="Five rules the product is built on" />
          <div className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {[
              [CircleDot, 'No invented numbers', 'Prices, demand indices and impact figures are computed from records on this deployment. When the sample is too small, the interface says so instead of estimating.'],
              [ShieldCheck, 'Verification is a review, not a purchase', 'A verified badge means documents were checked by an administrator. It is never sold, and it is not a guarantee of quality.'],
              [Leaf, 'Impact is estimated and labelled', 'Every impact record stores its factor, method version and verification state. None of it is presented as an audited carbon credit.'],
              [Users, 'Both sides see the same record', 'Offers, messages, collection events and transaction status are shared. No side gets a private version of what was agreed.'],
              [ArrowRight, 'Honest dependencies', 'Translation, payments and cross-border clearance depend on external providers and regulators. The interface names the dependency instead of hiding it.'],
            ].map(([Icon, title, body]) => {
              const I = Icon as typeof Leaf;
              return (
                <div key={String(title)} className="border-t border-line pt-4">
                  <I size={17} className="text-brand-700" />
                  <h3 className="mt-2 font-display text-[14.5px] font-bold">{title as string}</h3>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{body as string}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-sand py-14">
        <div className="container-page grid gap-8 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <h2 className="font-display text-[24px] font-extrabold tracking-[-0.025em]">Where the platform is today</h2>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">A pilot deployment with working marketplace, business and logistics workflows. Not a finished global network.</p>
          </div>
          <dl className="grid gap-4 sm:grid-cols-2">
            {[
              ['Working now', 'Accounts, listings, offers, transactions, inventory, sales, expenses, collection requests, quotations, reels, fashion profiles, reports and administration.'],
              ['Connected externally', 'Machine translation through a public API, and mobile money payment collection through Paypack once credentials are configured. Everything else runs on this deployment.'],
              ['Not connected', 'Customs clearance, live GPS, laboratory grading and external statistical datasets.'],
              ['Next', 'Field verification of grades and district-level collection routing.'],
            ].map(([term, body]) => (
              <div key={term} className="rounded-[6px] border border-line bg-white p-4">
                <dt className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">{term}</dt>
                <dd className="mt-1 text-[12px] leading-relaxed text-ink-2">{body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="bg-white py-12">
        <div className="container-page flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-[20px] font-extrabold">Built in Kigali, for the region</h2>
            <p className="mt-1 text-[12px] text-muted">Questions, corrections or partnership enquiries: <a href="mailto:hello@sukura.rw" className="font-medium text-brand-700">hello@sukura.rw</a></p>
          </div>
          <Link to="/contact" className="btn btn-outline btn-sm">Contact the team</Link>
        </div>
      </section>
    </div>
  );
}
