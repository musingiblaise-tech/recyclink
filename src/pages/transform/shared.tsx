import type { ReactNode } from 'react';
import { ShieldAlert, ShieldCheck, Wrench } from 'lucide-react';

export type Difficulty = 'beginner' | 'intermediate' | 'advanced';
export type Safety = 'household' | 'workshop' | 'professional-only';

export type Step = { title: string; body: string; minutes: number };

export type Pathway = {
  id: number;
  slug: string;
  title: string;
  materialSlug: string;
  materialName: string;
  product: string;
  summary: string;
  difficulty: Difficulty;
  safety: Safety;
  minutes: number;
  skills: string[];
  tools: string[];
  materials: string[];
  steps: Step[];
  qualityChecks: string[];
  mistakes: string[];
  buyers: string[];
  safetyNotes: string[];
  status: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  media?: { poster: string; materialImage: string } | null;
};

export type Source = { label: string; url: string | null; publisher: string | null; kind: string; claim: string | null };

export type ScanResult = {
  scan: {
    publicId: string;
    method: string;
    model: string | null;
    materialSlug: string | null;
    materialName: string | null;
    subtype: string | null;
    confidence: number | null;
    condition: string | null;
    reuse: string | null;
    evidence: string | null;
    verification: string | null;
    note: string;
  };
  pathways: Pathway[];
  market: { supplyListings: number; supplyQuantity: number; productListings: number } | null;
  materials?: { slug: string; name: string }[];
};

export type PlanSummary = {
  publicId: string;
  level: string;
  status: string;
  startedAt: string;
  updatedAt: string;
  product: { name: string; price: number | null; currency: string } | null;
  pathway: { slug: string; title: string; product: string; materialName: string; difficulty: Difficulty; safety: Safety; minutes: number };
  progress: { completed: number; total: number; percent: number };
};

export type PlanDetail = {
  plan: {
    publicId: string;
    level: string;
    status: string;
    completedSteps: number[];
    product: { name: string; description?: string; cost?: number | null; price?: number | null; currency: string; condition?: string } | null;
    startedAt: string;
    updatedAt: string;
    progress: { completed: number; total: number; percent: number };
  };
  pathway: Pathway;
  sources: Source[];
  market: { supplyListings: number; supplyQuantity: number; productListings: number };
};

export function downscale(file: File, max = 1100): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) { reject(new Error('canvas unavailable')); return; }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image could not be read')); };
    img.src = url;
  });
}

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

export const SAFETY_LABEL: Record<Safety, string> = {
  household: 'Household safe',
  workshop: 'Workshop',
  'professional-only': 'Professional only',
};

export function DifficultyTag({ value }: { value: Difficulty }) {
  const tone = value === 'beginner' ? 'text-brand-700' : value === 'intermediate' ? 'text-[#7a5a11]' : 'text-[#97233a]';
  return <span className={`text-[11px] font-semibold uppercase tracking-[0.08em] ${tone}`}>{DIFFICULTY_LABEL[value]}</span>;
}

export function SafetyTag({ value }: { value: Safety }) {
  const map = {
    household: { icon: ShieldCheck, cls: 'text-brand-700' },
    workshop: { icon: Wrench, cls: 'text-[#7a5a11]' },
    'professional-only': { icon: ShieldAlert, cls: 'text-[#97233a]' },
  } as const;
  const { icon: Icon, cls } = map[value];
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.08em] ${cls}`}>
      <Icon size={12} strokeWidth={2.2} /> {SAFETY_LABEL[value]}
    </span>
  );
}

export function MetaRow({ pathway }: { pathway: Pick<Pathway, 'difficulty' | 'safety' | 'minutes'> }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
      <DifficultyTag value={pathway.difficulty} />
      <SafetyTag value={pathway.safety} />
      <span className="text-[11.5px] text-muted">
        {pathway.minutes ? `About ${Math.round((pathway.minutes / 60) * 10) / 10} h of work` : 'Referral, no home work'}
      </span>
    </div>
  );
}

const KIND_LABEL: Record<string, string> = {
  institution: 'Institution',
  technical: 'Technical',
  editorial: 'SUKURA editorial',
};

export function SourceList({ sources }: { sources: Source[] }) {
  if (!sources.length) return <p className="text-[12.5px] text-muted">No sources are attached to this guide.</p>;
  return (
    <ul className="divide-y divide-line border-y border-line">
      {sources.map((s, i) => (
        <li key={`${s.label}-${i}`} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:gap-4">
          <div className="sm:w-52 sm:shrink-0">
            <span className={`text-[9.5px] font-semibold uppercase tracking-[0.1em] ${s.kind === 'editorial' ? 'text-[#7a5a11]' : 'text-brand-700'}`}>
              {KIND_LABEL[s.kind] || s.kind}
            </span>
            <p className="mt-0.5 text-[12.5px] font-medium leading-snug">{s.label}</p>
            {s.publisher && <p className="text-[11px] text-muted">{s.publisher}</p>}
          </div>
          <div className="flex-1">
            {s.claim && <p className="text-[12px] leading-relaxed text-ink-2">{s.claim}</p>}
            {s.url ? (
              <a href={s.url} target="_blank" rel="noreferrer noopener" className="mt-1 inline-block text-[11.5px] text-brand-700 underline decoration-brand-200 underline-offset-2 hover:decoration-brand-600">
                Open the source
              </a>
            ) : (
              <p className="mt-1 text-[11px] text-muted">Written by SUKURA. No external body has reviewed this step.</p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="border-t border-line pt-6">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-[16px] font-bold tracking-[-0.01em]">{title}</h2>
        {note && <span className="text-[11px] uppercase tracking-[0.08em] text-muted">{note}</span>}
      </div>
      {children}
    </section>
  );
}
