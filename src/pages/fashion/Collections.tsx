import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { date } from '../../lib/format';
import { EmptyState, LoadingBlock, PageHeader } from '../../components/ui';

type Row = {
  id: number; title: string; slug: string; description: string; cover_image: string; season: string;
  published_at: string; item_count: number; designer_brand: string; designer_slug: string;
};

export default function Collections() {
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    api<{ collections: Row[] }>('/collections').then((res) => setRows(res.collections)).catch(() => setRows([]));
  }, []);

  return (
    <div className="bg-[#f7f5ee]">
      <div className="border-b border-line bg-white">
        <div className="container-page py-8">
          <PageHeader eyebrow="SUKURA Fashion" title="Collections" sub="Seasonal bodies of work from studios building with recovered material. Each collection lists the pieces it contains." />
        </div>
      </div>
      <div className="container-page py-10">
        {!rows ? <LoadingBlock /> : rows.length === 0 ? <EmptyState title="No collections published yet" body="Designers publish collections from their studio profile." /> : (
          <div className="grid gap-6 md:grid-cols-2">
            {rows.map((c) => (
              <Link key={c.id} to={`/collections/${c.slug}`} className="group overflow-hidden rounded-[6px] border border-line bg-white">
                <div className="aspect-[16/9] overflow-hidden"><img src={c.cover_image} alt="" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" loading="lazy" /></div>
                <div className="p-5">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-muted">{c.designer_brand} · {c.season}</p>
                  <h2 className="mt-1 font-editorial text-[24px] leading-tight text-forest-950">{c.title}</h2>
                  <p className="mt-2 line-clamp-2 text-[12.5px] leading-relaxed text-ink-2">{c.description}</p>
                  <p className="mt-3 text-[11px] text-muted">{c.item_count} pieces · published {date(c.published_at)}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
