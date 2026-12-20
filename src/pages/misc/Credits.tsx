import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { LoadingBlock } from '../../components/ui';

type Credit = { title: string; artist: string; license: string; source: string };
type VideoCredit = { title: string; author: string; url: string; poster: string };
type Payload = { images: Record<string, Credit> | Credit[]; videos?: VideoCredit[]; note?: string };

export default function Credits() {
  const [data, setData] = useState<Payload | null>(null);

  useEffect(() => {
    api<Payload>('/credits').then(setData).catch(() => setData({ images: {} }));
  }, []);

  if (!data) return <LoadingBlock />;
  const rows: [string, Credit][] = Array.isArray(data.images)
    ? data.images.map((c, i) => [String(i), c])
    : Object.entries(data.images);

  return (
    <div className="bg-cream">
      <div className="container-page py-10">
        <p className="eyebrow">Attribution</p>
        <h1 className="mt-2 font-display text-[28px] font-extrabold tracking-[-0.03em]">Image credits</h1>
        <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-muted">
          Photographs used on this site are listed below with their author, licence and source. Product and material photography is illustrative — it does not depict a specific listing unless the listing page says so.
        </p>

        <div className="mt-6 overflow-hidden rounded-[6px] border border-line bg-white">
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>File</th><th>Work</th><th>Author</th><th>Licence</th><th>Source</th></tr></thead>
              <tbody>
                {rows.map(([file, c]) => (
                  <tr key={file}>
                    <td className="font-mono text-[10px] text-muted">{file}</td>
                    <td className="text-[11.5px]">{c.title}</td>
                    <td className="text-[11.5px]">{c.artist}</td>
                    <td className="text-[11px]">{c.license}</td>
                    <td><a href={c.source} target="_blank" rel="noreferrer" className="text-[10.5px] font-medium text-brand-700 hover:underline">Original ↗</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <p className="mt-3 text-[10.5px] text-muted">{data.note || `${rows.length} images credited.`}</p>

        {!!data.videos?.length && (
          <>
            <h2 className="mt-10 font-display text-[19px] font-bold tracking-[-0.02em]">Tutorial videos</h2>
            <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-muted">
              The Transform academy links to tutorials published on YouTube. Each one stays on its author's channel; SUKURA
              embeds it through the no-cookie player and does not host or re-edit it. The channel keeps every right to the footage.
            </p>
            <div className="mt-4 overflow-hidden rounded-[6px] border border-line bg-white">
              <div className="overflow-x-auto">
                <table className="table">
                  <thead><tr><th>Project</th><th>Channel</th><th>Video</th></tr></thead>
                  <tbody>
                    {data.videos.map((v) => (
                      <tr key={v.url}>
                        <td className="text-[11.5px]">{v.title}</td>
                        <td className="text-[11.5px]">{v.author}</td>
                        <td>
                          <a href={v.url} target="_blank" rel="noreferrer" className="text-[10.5px] font-medium text-brand-700 hover:underline">
                            Watch on YouTube ↗
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
