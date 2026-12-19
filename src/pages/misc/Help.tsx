import { Link } from 'react-router-dom';
import { ArrowRight, Mail, MessageSquare, ShieldCheck, Truck } from 'lucide-react';

const GROUPS = [
  {
    title: 'Accounts and access',
    items: [
      ['How do I reset my password?', 'Open the sign-in page and choose “Forgot password”. A reset link is generated for the email on your account. If the email does not arrive, contact support — do not create a second account.'],
      ['Can I change my email address?', 'Not from the settings page. Email changes require support so the account history stays attached to the right person.'],
      ['How do I add a business to my account?', 'Register as a business, or open your dashboard and create the business profile. You become the owner and can add details, submit verification and publish listings under the business name.'],
      ['Why can I not open the administration area?', 'Administration requires an administrator role. The role is granted server-side and is not available through the interface.'],
    ],
  },
  {
    title: 'Listings and trading',
    items: [
      ['What unit should I use?', 'Use the unit that buyers in that trade actually use: kilograms for most material, tonnes for bulk loads, pieces for equipment or garments. The listing form changes the available units by category.'],
      ['What does “condition” mean?', 'It describes what a buyer will receive: clean and sorted, mixed but recoverable, requires cleaning, processed, reusable. It is a self-declaration, not a laboratory grade.'],
      ['How does an offer become a transaction?', 'The seller accepts an offer. That creates a transaction with the agreed quantity and price, which both parties then confirm and move through collection and delivery.'],
      ['Can I cancel a transaction?', 'Yes, while it is in an open state. A cancellation is recorded with a note. Once a transaction is completed it is closed.'],
      ['What if the material is not as described?', 'Open a dispute from the transaction page before marking it complete. The messages, offer and collection events stay available for review.'],
    ],
  },
  {
    title: 'Collection and delivery',
    items: [
      ['Who sets transport prices?', 'Logistics providers quote. SUKURA does not set or guarantee transport prices, and does not take a commission on quotations in this deployment.'],
      ['Is there live GPS tracking?', 'No. Status updates are recorded by the parties: assigned, scheduled, collected, in transit, delivered. Live tracking requires a provider integration that is not connected here.'],
      ['Can I attach a collection to a transaction?', 'Yes. Open the transaction and choose “Request collection”; the request stays linked to it.'],
    ],
  },
  {
    title: 'Impact and verification',
    items: [
      ['When is an impact record created?', 'When a transaction is marked complete. The record stores the weight, the factor applied and the method version.'],
      ['Why is my record unverified?', 'All new records start unverified. An administrator reviews the underlying transaction before a certificate can be issued.'],
      ['What does a verified business badge mean?', 'That the registration and premises documents were reviewed against the profile. It is not a guarantee of material quality or solvency.'],
    ],
  },
];

export default function Help() {
  return (
    <div className="bg-cream">
      <div className="border-b border-line bg-white">
        <div className="container-page py-10">
          <p className="eyebrow">Help centre</p>
          <h1 className="mt-2 font-display text-[clamp(26px,3vw,36px)] font-extrabold tracking-[-0.03em]">Practical answers</h1>
          <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-muted">Written for the questions that come up when material, money and transport meet. If something is missing, tell us.</p>
        </div>
      </div>

      <div className="container-page grid gap-8 py-10 lg:grid-cols-[1fr_280px]">
        <div className="space-y-8">
          {GROUPS.map((group) => (
            <section key={group.title}>
              <h2 className="font-display text-[16px] font-bold">{group.title}</h2>
              <div className="mt-3 divide-y divide-line overflow-hidden rounded-[6px] border border-line bg-white">
                {group.items.map(([q, a]) => (
                  <details key={q} className="group">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[12.5px] font-medium hover:bg-cream">
                      {q}
                      <span className="text-muted transition-transform group-open:rotate-45">+</span>
                    </summary>
                    <div className="px-4 pb-3.5 text-[12px] leading-relaxed text-ink-2">{a}</div>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>

        <aside className="space-y-4">
          <div className="rounded-[6px] border border-line bg-white p-4">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Quick links</h2>
            <ul className="mt-2 space-y-1.5 text-[11.5px]">
              {[
                ['/marketplace', 'Browse listings'],
                ['/sell', 'Publish material'],
                ['/logistics', 'Collection requests'],
                ['/impact#method', 'Impact methodology'],
                ['/legal/terms', 'Terms of use'],
                ['/legal/privacy', 'Privacy notice'],
              ].map(([to, label]) => (
                <li key={to}><Link to={to} className="flex items-center justify-between text-ink-2 hover:text-brand-700">{label} <ArrowRight size={11} className="flip-x" /></Link></li>
              ))}
            </ul>
          </div>
          <div className="rounded-[6px] border border-line bg-white p-4">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Still stuck?</h2>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">Send the listing reference or transaction ID so support can find the record.</p>
            <Link to="/contact" className="btn btn-primary btn-sm mt-3 w-full justify-center"><Mail size={13} /> Contact support</Link>
          </div>
          <div className="rounded-[6px] border border-line bg-white p-4 text-[10.5px] leading-relaxed text-muted">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-ink"><ShieldCheck size={12} /> Safety</p>
            <p className="mt-1">Never share passwords or one-time codes. SUKURA support will never ask for them.</p>
            <p className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-ink"><Truck size={12} /> Loading</p>
            <p className="mt-1">Photograph the load at collection and delivery. Weight disputes are much easier to settle with a photo and a weighbridge ticket.</p>
            <p className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-ink"><MessageSquare size={12} /> Keep it in the thread</p>
            <p className="mt-1">Agreements made by phone are not visible to the other party later. Confirm them in messages.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
