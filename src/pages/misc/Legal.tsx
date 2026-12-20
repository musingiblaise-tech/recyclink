import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { LoadingBlock } from '../../components/ui';

type Doc = { slug: string; title: string; updated: string; sections: [string, string[]][] };

const DOCS: Doc[] = [
  {
    slug: 'terms', title: 'Terms of use', updated: '12 January 2026',
    sections: [
      ['The service', [
        'SUKURA is a platform that helps people and businesses publish recyclable material, discover buyers and sellers, negotiate, and coordinate collection. SUKURA is not a party to the sale of material between users.',
        'This deployment is a pilot. Features may change, and some integrations described in the interface are not connected yet. Where a feature is not connected, the interface says so.',
      ]],
      ['Accounts', [
        'You must provide accurate information and keep your credentials secure. You are responsible for activity under your account.',
        'Business accounts must be authorised to act for the organisation they represent. Verification documents must be genuine.',
      ]],
      ['Listings and conduct', [
        'You must describe material accurately: quantity, unit, condition, quality and location. Do not list material you do not have the right to sell.',
        'Hazardous, prohibited or illegally obtained material must not be listed. Electronic waste may only be listed by parties authorised to handle it under applicable law.',
      ]],
      ['Transactions', [
        'An accepted offer creates a transaction record between the buyer and seller. How the money moves depends on how this deployment is configured, and the transaction page states which applies: recorded between the parties, collected by a mobile money provider, or held in escrow until the buyer confirms delivery.',
        'Both parties are responsible for confirming quantity, quality and collection before marking a transaction complete.',
      ]],
      ['Liability', [
        'SUKURA does not guarantee the quality, legality or availability of listed material, the solvency of any user, or the performance of any logistics provider.',
        'To the extent permitted by law, SUKURA is not liable for indirect or consequential loss arising from transactions between users.',
      ]],
      ['Changes', [
        'We may update these terms as the pilot develops. Material changes will be announced in the interface. Continued use after a change constitutes acceptance.',
      ]],
    ],
  },
  {
    slug: 'privacy', title: 'Privacy notice', updated: '12 January 2026',
    sections: [
      ['What we collect', [
        'Account details: name, email, password hash, country, language and account type. Business accounts also provide organisation details and verification references.',
        'Activity data: listings, offers, messages, transactions, collection requests and impact records. Technical data: session identifier and IP address for security and audit.',
      ]],
      ['Why we use it', [
        'To operate the marketplace and keep a shared record of transactions; to verify businesses; to prevent fraud and abuse; to produce aggregate market and impact reporting; and to respond to support requests.',
      ]],
      ['What is public', [
        'Business profiles, listings, reels and reviews are public. Messages, offers, contact details on transactions and verification documents are visible only to the parties involved and to administrators where required.',
      ]],
      ['Processors', [
        'Machine translation is sent to a public translation API when you use the translation tool. Hosting and file storage run on the deployment infrastructure. When payment collection or escrow is enabled, the mobile money number and payment references are shared with the payment provider named on the transaction page.',
      ]],
      ['Retention and your rights', [
        'Transaction and audit records are retained to preserve the commercial record and meet legal obligations. You may request access, correction or deletion of other personal data by writing to legal@sukura.rw.',
        'Deletion of an account does not erase completed transaction records that the other party also relies on; those records are retained with the minimum identifying data required.',
      ]],
    ],
  },
  {
    slug: 'cookies', title: 'Cookies', updated: '12 January 2026',
    sections: [
      ['What we set', [
        'A single session cookie keeps you signed in. It is HTTP-only and is removed when you sign out or when it expires.',
        'Your language preference is stored in your browser so the interface opens in the language you chose.',
      ]],
      ['What we do not set', [
        'No advertising cookies, no third-party analytics scripts and no cross-site trackers are used in this deployment.',
      ]],
    ],
  },
  {
    slug: 'acceptable-use', title: 'Acceptable use', updated: '12 January 2026',
    sections: [
      ['Prohibited content', [
        'Illegal material, stolen goods, hazardous waste outside authorised channels, wildlife products, and material that misrepresents its origin or grade.',
        'Content that harasses, defrauds or impersonates another person or business.',
      ]],
      ['Prohibited behaviour', [
        'Creating multiple accounts to evade a suspension; scraping personal data; attempting to access another user\'s records; manipulating prices through fake offers.',
      ]],
      ['Enforcement', [
        'Reports are reviewed by an administrator. Content may be removed and accounts suspended. Decisions are recorded in the audit log and the affected account is notified.',
      ]],
    ],
  },
];

export default function Legal() {
  const { doc } = useParams();
  const [meta, setMeta] = useState<{ updated: string; dataController: string; contact: string } | null>(null);
  useEffect(() => { api<any>('/legal').then(setMeta).catch(() => {}); }, []);
  const current = DOCS.find((d) => d.slug === doc) || DOCS[0];

  if (!meta) return <LoadingBlock />;

  return (
    <div className="bg-cream">
      <div className="container-page grid gap-8 py-10 lg:grid-cols-[220px_1fr]">
        <aside>
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Legal</p>
          <nav className="mt-2 overflow-hidden rounded-[6px] border border-line bg-white py-1">
            {DOCS.map((d) => (
              <Link key={d.slug} to={`/legal/${d.slug}`} className={`block px-3.5 py-2 text-[12px] font-medium ${d.slug === current.slug ? 'bg-brand-50 text-brand-700' : 'text-ink-2 hover:bg-cream'}`}>{d.title}</Link>
            ))}
          </nav>
          <div className="mt-3 rounded-[6px] border border-line bg-white p-3 text-[10px] leading-relaxed text-muted">
            <p className="font-semibold text-ink-2">Data controller</p>
            <p className="mt-1">{meta.dataController}</p>
            <p className="mt-2">Questions: <a href={`mailto:${meta.contact}`} className="text-brand-700">{meta.contact}</a></p>
          </div>
        </aside>

        <article className="max-w-2xl">
          <h1 className="font-display text-[26px] font-extrabold tracking-[-0.03em]">{current.title}</h1>
          <p className="mt-1 text-[11px] text-muted">Last updated {current.updated} · pilot deployment</p>
          <div className="mt-6 space-y-6">
            {current.sections.map(([heading, paragraphs], i) => (
              <section key={heading}>
                <h2 className="font-display text-[15px] font-bold">{i + 1}. {heading}</h2>
                {paragraphs.map((p) => <p key={p} className="mt-2 text-[12.5px] leading-[1.8] text-ink-2">{p}</p>)}
              </section>
            ))}
          </div>
          <p className="mt-8 border-t border-line pt-4 text-[10.5px] leading-relaxed text-muted">
            This document describes how the pilot operates. It is not legal advice to users, and it does not replace the terms of any contract you sign with another party.
          </p>
        </article>
      </div>
    </div>
  );
}
