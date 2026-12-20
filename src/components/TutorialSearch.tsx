import { ExternalLink, Play } from 'lucide-react';

/**
 * Opens a YouTube search built from the project itself.
 *
 * These are unverified search results, not videos SUKURA has watched, so the label
 * says so and the link opens in a new tab rather than embedding a stranger's footage
 * beside a safety-critical method.
 */
export function TutorialSearch({
  title,
  material,
  product,
  skills = [],
}: {
  title: string;
  material?: string | null;
  product?: string | null;
  skills?: string[];
}) {
  const terms = [title, material, product, skills[0], 'recycling tutorial']
    .filter(Boolean)
    .join(' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const href = `https://www.youtube.com/results?search_query=${encodeURIComponent(terms)}`;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-[6px] border border-line px-2.5 py-1.5 text-[11.5px] font-semibold text-ink hover:bg-cream"
      >
        <Play size={12} aria-hidden="true" />
        Watch tutorials
        <ExternalLink size={11} aria-hidden="true" className="opacity-60" />
      </a>
      <span className="text-[10.5px] text-muted">
        Opens a YouTube search. Results are not reviewed by SUKURA — check the method against the steps above.
      </span>
    </div>
  );
}
