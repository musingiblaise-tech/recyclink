import { useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';

export type PathwayMedia = {
  material: { image: string; caption: string; credit: string; source: string };
  video: {
    provider: string; id: string; title: string; author: string; length: string;
    url: string; embed: string; poster: string; note: string;
  };
};

/**
 * The tutorial is a third-party YouTube upload. Nothing is requested from
 * youtube until the reader presses play, and the embed uses the no-cookie host
 * so no tracking happens on a page they only scrolled past.
 */
export function VideoTutorial({ video }: { video: PathwayMedia['video'] }) {
  const [playing, setPlaying] = useState(false);
  return (
    <figure className="overflow-hidden rounded-[7px] border border-line bg-white">
      <div className="relative aspect-video bg-forest-950">
        {playing ? (
          <iframe
            src={`${video.embed}&autoplay=1`}
            title={video.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture"
            allowFullScreen
            className="h-full w-full"
          />
        ) : (
          <button type="button" onClick={() => setPlaying(true)} className="group h-full w-full" aria-label={`Play the tutorial: ${video.title}`}>
            <img src={video.poster} alt="" className="h-full w-full object-cover" loading="lazy" />
            <span className="absolute inset-0 bg-forest-950/25 transition-colors group-hover:bg-forest-950/10" />
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/95 shadow-[0_2px_10px_rgba(0,0,0,0.25)] transition-transform group-hover:scale-105">
                <Play size={17} className="ms-0.5 fill-forest-950 text-forest-950" />
              </span>
            </span>
            <span className="absolute bottom-2.5 end-2.5 rounded bg-forest-950/85 px-1.5 py-0.5 text-[10px] font-semibold text-white num">{video.length}</span>
          </button>
        )}
      </div>
      <figcaption className="px-3.5 py-3">
        <p className="text-[12px] font-semibold leading-snug">{video.title}</p>
        <p className="mt-0.5 text-[11px] text-muted">
          {video.author} on YouTube ·{' '}
          <a href={video.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-brand-700 hover:underline">
            open on YouTube <ExternalLink size={10} />
          </a>
        </p>
        <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted">{video.note}</p>
      </figcaption>
    </figure>
  );
}

export function MaterialPlate({ material }: { material: PathwayMedia['material'] }) {
  return (
    <figure className="overflow-hidden rounded-[7px] border border-line bg-white">
      <img src={material.image} alt={material.caption} className="aspect-[4/3] w-full object-cover" loading="lazy" />
      <figcaption className="px-3.5 py-3">
        <p className="text-[10px] uppercase tracking-[0.1em] text-muted">The material it starts from</p>
        <p className="mt-1 text-[12px] font-medium leading-snug">{material.caption}</p>
        <p className="mt-1 text-[10.5px] text-muted">
          <a href={material.source} target="_blank" rel="noopener noreferrer" className="hover:underline">{material.credit}</a>
        </p>
      </figcaption>
    </figure>
  );
}
