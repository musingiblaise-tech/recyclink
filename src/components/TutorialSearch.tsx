import { useEffect, useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';
import { api } from '../lib/api';

type Video = { videoId: string; title: string; channel: string; publishedAt: string; thumbnail: string };

/**
 * Search results, not endorsements. SUKURA has not watched these videos, so the panel
 * says so and links out rather than embedding a stranger's footage beside a method the
 * project describes as professional-only.
 */
export function TutorialSearch({
  slug,
  title,
  material,
  product,
  skills = [],
}: {
  slug: string;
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
  const searchHref = `https://www.youtube.com/results?search_query=${encodeURIComponent(terms)}`;

  const [videos, setVideos] = useState<Video[] | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [curated, setCurated] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    let alive = true;
    setVideos(null);
    setReason(null);
    setCurated(false);

    const load = async () => {
      // A video an administrator attached wins over anything the search returns.
      try {
        const chosen = await api<{ videos: Video[]; curated: boolean }>(`/transform/pathways/${slug}/videos`);
        if (!alive) return;
        if (chosen.curated) {
          setNotes(Object.fromEntries(chosen.videos.map((v: any) => [v.videoId, v.note || ''])));
          setCurated(true);
          setVideos(chosen.videos);
          return;
        }
      } catch { /* fall through to search */ }

      try {
        const found = await api<{ videos: Video[]; reason?: string }>(`/transform/tutorials?q=${encodeURIComponent(terms)}`);
        if (!alive) return;
        setVideos(found.videos || []);
        if (found.reason) setReason(found.reason);
      } catch {
        if (alive) setVideos([]);
      }
    };

    load();
    return () => {
      alive = false;
    };
  }, [slug, terms]);

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <a
          href={searchHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-[6px] border border-line px-2.5 py-1.5 text-[11.5px] font-semibold text-ink hover:bg-cream"
        >
          <Play size={12} aria-hidden="true" />
          Search all tutorials
          <ExternalLink size={11} aria-hidden="true" className="opacity-60" />
        </a>
        <span className="text-[10.5px] text-muted">
          {curated
            ? 'Chosen and watched by SUKURA. Follow the steps above if the video differs.'
            : 'Results are not reviewed by SUKURA — check the method against the steps above.'}
        </span>
      </div>

      {videos === null && <p className="mt-2 text-[11px] text-muted">Looking for videos…</p>}

      {videos && videos.length > 0 && (
        <figure className="mt-2.5">
          <div className="aspect-video w-full max-w-[560px] overflow-hidden rounded-[6px] border border-line bg-black">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${videos[0].videoId}?rel=0&modestbranding=1`}
              title={videos[0].title}
              loading="lazy"
              allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="h-full w-full"
            />
          </div>
          <figcaption className="mt-1.5 max-w-[560px] text-[10.5px] leading-relaxed text-muted">
            {videos[0].title} — {videos[0].channel}.{' '}
            {notes[videos[0].videoId] || (curated
              ? 'Chosen and watched by SUKURA.'
              : 'Not reviewed by SUKURA; check it against the steps above before following it.')}
          </figcaption>
        </figure>
      )}

      {videos && videos.length > 1 && (
        <ul className="mt-2 grid gap-1.5">
          {videos.slice(1).map((v) => (
            <li key={v.videoId}>
              <a
                href={`https://www.youtube.com/watch?v=${v.videoId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-2.5 rounded-[6px] border border-line p-1.5 hover:bg-cream"
              >
                <img
                  src={v.thumbnail}
                  alt=""
                  width={96}
                  height={54}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-[54px] w-[96px] shrink-0 rounded-[4px] object-cover"
                />
                <span className="min-w-0">
                  <span className="line-clamp-2 block text-[11.5px] font-medium leading-snug text-ink">{v.title}</span>
                  <span className="mt-0.5 block text-[10.5px] text-muted">
                    {v.channel} · YouTube
                  </span>
                  {notes[v.videoId] && (
                    <span className="mt-0.5 block text-[10.5px] leading-snug text-muted">{notes[v.videoId]}</span>
                  )}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}

      {videos && videos.length === 0 && reason && <p className="mt-2 text-[11px] text-muted">{reason}</p>}
    </div>
  );
}
