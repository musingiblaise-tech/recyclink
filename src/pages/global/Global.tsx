import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Globe2, Ship, FileCheck2, MessageSquare } from 'lucide-react';
import { api } from '../../lib/api';
import { num } from '../../lib/format';
import { Avatar, Chip, LoadingBlock, SectionHead, Verified } from '../../components/ui';

type Business = { id: number; name: string; slug: string; industry: string; country: string; city: string; tagline: string; logoColor: string; verified: boolean; listings: number };

export default function Global() {
  const [rows, setRows] = useState<Business[] | null>(null);
  const [countries, setCountries] = useState<{ country: string; n: number }[]>([]);

  useEffect(() => {
    api<{ businesses: Business[]; countries: { country: string; n: number }[] }>('/businesses?limit=6&verified=true')
      .then((res) => { setRows(res.businesses); setCountries(res.countries); })
      .catch(() => setRows([]));
  }, []);

  const names: Record<string, string> = { RW: 'Rwanda', KE: 'Kenya', UG: 'Uganda', TZ: 'Tanzania', CD: 'DR Congo' };

  return (
    <div className="bg-cream">
      <section className="border-b border-line bg-white">
        <div className="container-page grid gap-10 py-12 lg:grid-cols-[1.1fr_1fr] lg:py-16">
          <div>
            <p className="eyebrow">SUKURA Global Connections</p>
            <h1 className="mt-2 font-display text-[clamp(27px,3.3vw,40px)] font-extrabold leading-[1.08] tracking-[-0.03em]">
              Rwanda first. Then the region.
            </h1>
            <p className="mt-4 max-w-lg text-[14px] leading-relaxed text-ink-2">
              Buyers in Kenya, Uganda, Tanzania and the DRC already source recovered material from this region. SUKURA keeps the supplier profile, the material specification and the enquiry in one thread — and is explicit about what still needs a clearing agent or a regulator.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link to="/businesses" className="btn btn-primary">Browse the directory <ArrowRight size={14} className="flip-x" /></Link>
              <Link to="/register" className="btn btn-outline">List your business</Link>
            </div>
          </div>
          <div className="rounded-[8px] border border-line bg-white p-4">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Where businesses are registered</p>
            <ul className="mt-2 divide-y divide-line">
              {(countries.length ? countries : [{ country: 'RW', n: 0 }]).map((c) => (
                <li key={c.country} className="flex items-center justify-between py-2.5">
                  <span className="flex items-center gap-2 text-[12px]"><Globe2 size={13} className="text-muted" /> {names[c.country] || c.country}</span>
                  <span className="text-[11px] text-muted num">{num(c.n)} {c.n === 1 ? 'business' : 'businesses'}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 border-t border-line pt-2 text-[10px] leading-relaxed text-muted">Country coverage grows as businesses register. SUKURA does not claim a presence it does not have.</p>
          </div>
        </div>
      </section>

      <section className="bg-white py-12">
        <div className="container-page">
          <SectionHead align="start" eyebrow="Cross-border trade" title="What SUKURA does — and what it does not" />
          <div className="mt-6 grid gap-x-10 gap-y-6 sm:grid-cols-2">
            {[
              [CheckCircle2, 'Connect you to the buyer', 'Business profiles, material specifications, quantities and public contact details, with enquiries kept in one thread.'],
              [FileCheck2, 'Record the specification', 'Grade, moisture, contamination and packaging are recorded on the listing so the buyer knows what to expect.'],
              [Ship, 'Point you to transport', 'Logistics providers with cross-border experience quote for the load. You choose and contract directly.'],
              [MessageSquare, 'Keep the record', 'Messages, offers and transaction events stay attached to the listing for both parties.'],
            ].map(([Icon, title, body]) => {
              const I = Icon as typeof Globe2;
              return (
                <div key={String(title)} className="flex gap-3">
                  <I size={17} className="mt-0.5 shrink-0 text-brand-700" />
                  <div>
                    <p className="text-[12.5px] font-semibold">{title as string}</p>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{body as string}</p>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-7 rounded-[6px] border border-[#e5d3a6] bg-[#fdf8ec] p-4">
            <p className="text-[12px] font-semibold text-[#6b4d0c]">What SUKURA does not do</p>
            <ul className="mt-1.5 grid gap-1 text-[11px] leading-relaxed text-[#6b4d0c]/90 sm:grid-cols-2">
              <li>· Clear customs or act as an import/export agent.</li>
              <li>· Certify that material meets another country's import rules.</li>
              <li>· Hold funds or guarantee payment across borders.</li>
              <li>· Provide legal or tax advice on the transaction.</li>
            </ul>
            <p className="mt-2 text-[10.5px] text-[#6b4d0c]/80">Confirm documentary requirements with a licensed clearing agent and the destination authority before shipping.</p>
          </div>
        </div>
      </section>

      <section className="py-12">
        <div className="container-page">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-[22px] font-extrabold tracking-[-0.02em]">Verified businesses open to trade</h2>
              <p className="mt-1 text-[12px] text-muted">Registered organisations with reviewed documents.</p>
            </div>
            <Link to="/businesses?verified=true" className="text-[12px] font-semibold text-brand-700 hover:underline">See all →</Link>
          </div>
          {!rows ? <LoadingBlock /> : (
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rows.map((b) => (
                <Link key={b.id} to={`/businesses/${b.slug}`} className="rounded-[7px] border border-line bg-white p-4 transition-colors hover:border-line-2">
                  <div className="flex items-start gap-3">
                    <Avatar name={b.name} color={b.logoColor} size={38} square />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5"><p className="truncate text-[12.5px] font-semibold">{b.name}</p>{b.verified && <Verified verified />}</div>
                      <p className="text-[10.5px] text-muted">{b.industry}</p>
                      <p className="text-[10.5px] text-muted">{b.city}, {names[b.country] || b.country}</p>
                    </div>
                  </div>
                  <p className="mt-2 line-clamp-2 text-[11.5px] leading-relaxed text-muted">{b.tagline}</p>
                  <p className="mt-2 border-t border-line pt-2 text-[10.5px] text-brand-700">{num(b.listings)} active listings</p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="border-t border-line bg-sand py-12">
        <div className="container-page grid gap-8 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <h2 className="font-display text-[22px] font-extrabold tracking-[-0.02em]">A trade enquiry, step by step</h2>
            <p className="mt-1.5 text-[12.5px] text-muted">What actually happens between first contact and a signed contract.</p>
          </div>
          <ol className="space-y-3">
            {[
              ['Find and qualify', 'Open the business profile, check verification and read the material specification. Ask for a sample.'],
              ['Agree the specification', 'Grade, moisture, contamination, packaging and quantity — in writing, in the thread.'],
              ['Agree the terms', 'Price basis, Incoterms, loading responsibility and payment method. Cross-border settlement is arranged between the parties; the transaction records the agreement.'],
              ['Arrange documents and transport', 'Clearing agent, certificate of origin, permits where required. Providers quote through Logistics.'],
            ].map(([title, body], i) => (
              <li key={title} className="flex gap-3 rounded-[6px] border border-line bg-white p-3.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest-900 text-[10px] font-bold text-white num">{i + 1}</span>
                <div><p className="text-[12.5px] font-semibold">{title}</p><p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{body}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}
