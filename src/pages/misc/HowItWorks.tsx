import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { SectionHead } from '../../components/ui';

const TRACKS = [
  {
    title: 'Sell material',
    intro: 'For collectors, households and small businesses with material to move.',
    steps: [
      ['Photograph and describe', 'Open SUKURA AI, upload a photo and note what you know. The tool suggests a category; you confirm it.'],
      ['Publish the listing', 'Quantity, unit, condition, district and asking price. Set a minimum order if you have one.'],
      ['Answer enquiries', 'Buyers message you with the listing attached. Offers arrive in your dashboard.'],
      ['Agree and hand over', 'Accept an offer to create a transaction. Record collection and completion as it happens.'],
    ],
    to: '/sell',
    cta: 'Create a listing',
  },
  {
    title: 'Buy material',
    intro: 'For recyclers, manufacturers and traders sourcing feedstock.',
    steps: [
      ['Filter to what you can process', 'Category, grade, quantity, district and verified suppliers only.'],
      ['Check the evidence', 'Read the condition and quality fields. Ask for a sample before a large order.'],
      ['Make an offer', 'Offer a price per unit with a quantity and a message. Negotiate in the thread.'],
      ['Arrange collection', 'Publish a collection request and compare provider quotations.'],
    ],
    to: '/marketplace',
    cta: 'Browse the marketplace',
  },
  {
    title: 'Run a business',
    intro: 'For recycling companies, workshops and design studios.',
    steps: [
      ['Create the business profile', 'Industry, location, contact details and a description buyers can rely on.'],
      ['Record stock and sales', 'Inventory with reorder levels; sales and purchases with real prices.'],
      ['Submit for verification', 'Provide a registration reference. An administrator reviews it before a badge appears.'],
      ['Use the analytics', 'Six-month revenue and cost trend, expense breakdown and listing performance.'],
    ],
    to: '/business',
    cta: 'Open business tools',
  },
];

export default function HowItWorks() {
  return (
    <div className="bg-cream">
      <div className="border-b border-line bg-white">
        <div className="container-page py-10">
          <p className="eyebrow">How it works</p>
          <h1 className="mt-2 max-w-2xl font-display text-[clamp(26px,3.2vw,38px)] font-extrabold leading-[1.1] tracking-[-0.03em]">
            Three ways in. One shared record.
          </h1>
          <p className="mt-3 max-w-xl text-[13.5px] leading-relaxed text-ink-2">
            Sellers, buyers and businesses use the same listings, offers and transactions. What changes is the workspace around them.
          </p>
        </div>
      </div>

      <div className="container-page py-10">
        <div className="grid gap-6 lg:grid-cols-3">
          {TRACKS.map((track, t) => (
            <section key={track.title} className="flex flex-col rounded-[7px] border border-line bg-white">
              <div className="border-b border-line px-5 py-4">
                <p className="font-display text-[10px] font-bold tracking-[0.12em] text-muted">0{t + 1}</p>
                <h2 className="mt-1 font-display text-[18px] font-extrabold tracking-[-0.02em]">{track.title}</h2>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{track.intro}</p>
              </div>
              <ol className="flex-1 divide-y divide-line">
                {track.steps.map(([title, body], i) => (
                  <li key={title} className="flex gap-3 px-5 py-3.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sand text-[9.5px] font-bold text-ink-2 num">{i + 1}</span>
                    <div>
                      <p className="text-[12px] font-semibold">{title}</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{body}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="border-t border-line p-4">
                <Link to={track.to} className="btn btn-outline btn-sm w-full justify-center">{track.cta} <ArrowRight size={13} className="flip-x" /></Link>
              </div>
            </section>
          ))}
        </div>

        <section className="mt-12">
          <SectionHead align="start" eyebrow="The record" title="What happens after an offer is accepted" />
          <div className="mt-6 overflow-x-auto">
            <div className="flex min-w-[760px] items-stretch gap-0">
              {[
                ['Offer accepted', 'A transaction is created with the agreed quantity and price.'],
                ['Confirmed', 'Both parties confirm the terms before anything moves.'],
                ['Collection', 'A request is published; providers quote; one is assigned.'],
                ['Delivered', 'The receiving party marks delivery. The record stores who and when.'],
                ['Completed', 'Impact is calculated and the listing quantity is updated.'],
              ].map(([title, body], i, arr) => (
                <div key={title} className="relative flex-1 border-t-2 border-forest-900 pt-3 pe-4">
                  <span className="absolute -top-[5px] start-0 h-2 w-2 rounded-full bg-forest-900" />
                  <p className="text-[11.5px] font-semibold">{title}</p>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-muted">{body}</p>
                  {i < arr.length - 1 && <ArrowRight size={12} className="absolute -top-[7px] end-1 text-line-2 flip-x" />}
                </div>
              ))}
            </div>
          </div>
          <p className="mt-4 max-w-2xl text-[11px] leading-relaxed text-muted">
            Only the parties to a transaction can move it forward. Every change is timestamped and visible to both sides, and an administrator can review the history if a dispute is opened.
          </p>
        </section>

        <section className="mt-12 grid gap-4 sm:grid-cols-3">
          {[
            ['No listing fee during the pilot', 'Publishing material is free. Premium placement and business subscriptions are not enabled yet.'],
            ['Payment handling is stated, not assumed', 'Each transaction page says which arrangement applies: recorded between the parties, collected by a mobile money provider, or held in escrow until delivery is confirmed.'],
            ['Disputes have a route', 'Either party can open a dispute. The transaction history, messages and collection events are preserved for review.'],
          ].map(([title, body]) => (
            <div key={title} className="rounded-[6px] border border-line bg-white p-4">
              <p className="text-[12px] font-semibold">{title}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">{body}</p>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
