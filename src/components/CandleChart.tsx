import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { money } from '../lib/format';

type Candle = {
  week: string;
  open: number;
  close: number;
  high: number;
  low: number;
  volume: number;
  count: number;
  unit: string | null;
  thin: boolean;
};

type Payload = {
  series: Candle[];
  basis: { transactions: number; weeks: number; thinWeeks: number; statement: string };
};

const W = 960;
const H = 236;
const PAD = { top: 14, right: 58, bottom: 26, left: 6 };
const PLOT_H = H - PAD.top - PAD.bottom - 40;

const weekLabel = (week: string) => {
  const [year, wk] = week.split('-');
  return `${year} w${wk}`;
};

export function CandleChart({ range, category, province }: { range: string; category: string | null; province: string | null }) {
  const [data, setData] = useState<Payload | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setData(null);
    setFailed(false);
    const qs = new URLSearchParams({ range });
    if (category) qs.set('category', category);
    if (province) qs.set('province', province);
    api<Payload>(`/intelligence/candles?${qs.toString()}`)
      .then(setData)
      .catch(() => setFailed(true));
  }, [range, category, province]);

  const series = data?.series ?? [];
  const last = series[series.length - 1];
  const prev = series[series.length - 2];
  const change = last && prev && prev.close ? ((last.close - prev.close) / prev.close) * 100 : null;
  const unit = last?.unit ? `RWF/${last.unit}` : 'RWF per unit';

  const lows = series.map((c) => c.low);
  const highs = series.map((c) => c.high);
  const min = Math.min(...lows);
  const max = Math.max(...highs);
  const span = max - min || max || 1;
  const y = (v: number) => PAD.top + PLOT_H - ((v - min) / span) * PLOT_H;
  const step = (W - PAD.left - PAD.right) / Math.max(series.length, 1);
  const bodyW = Math.min(14, Math.max(3, step * 0.55));

  return (
    <section className="mt-5 rounded-[6px] border border-line bg-white">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <h2 className="font-display text-[13.5px] font-bold">Paid prices</h2>
          <p className="mt-0.5 text-[11px] text-muted">
            Weekly candles from completed transactions. {unit}.
          </p>
        </div>
        {last && (
          <div className="text-end">
            <p className="font-display text-[22px] font-bold leading-none tabular-nums">{money(last.close)}</p>
            {change !== null && (
              <p className={`mt-1 text-[11.5px] font-semibold tabular-nums ${change >= 0 ? 'text-brand-700' : 'text-[#b3261e]'}`}>
                {change >= 0 ? '▲' : '▼'} {Math.abs(change).toFixed(1)}% vs previous week
              </p>
            )}
          </div>
        )}
      </div>

      {failed && <p className="px-4 py-6 text-[12px] text-muted">The chart could not load. Try again in a moment.</p>}

      {!failed && !data && <p className="px-4 py-6 text-[12px] text-muted">Loading paid prices…</p>}

      {!failed && data && series.length === 0 && (
        <div className="px-4 py-10 text-center">
          <p className="text-[12.5px] font-medium text-ink">No completed transactions yet</p>
          <p className="mx-auto mt-1 max-w-[46ch] text-[11.5px] leading-relaxed text-muted">{data.basis.statement}</p>
        </div>
      )}

      {!failed && data && series.length > 0 && (
        <div className="px-1 pb-1 pt-0.5">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Weekly price candles from completed transactions">
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const v = min + span * t;
              return (
                <g key={t}>
                  <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="currentColor" strokeOpacity="0.12" strokeWidth="1" />
                  <text x={W - PAD.right + 8} y={y(v) + 3.5} className="fill-current text-[9px] opacity-60">
                    {Math.round(v).toLocaleString()}
                  </text>
                </g>
              );
            })}

            {series.map((c, i) => {
              const x = PAD.left + step * i + step / 2;
              const up = c.close >= c.open;
              const colour = up ? '#1a7f3c' : '#b3261e';
              const top = y(Math.max(c.open, c.close));
              const bottom = y(Math.min(c.open, c.close));
              const h = Math.max(1.5, bottom - top);
              const vMax = Math.max(...series.map((s) => s.volume)) || 1;
              const vh = (c.volume / vMax) * 30;
              const label = `${weekLabel(c.week)} · open ${Math.round(c.open)} · high ${Math.round(c.high)} · low ${Math.round(c.low)} · close ${Math.round(c.close)} · ${c.count} sale${c.count === 1 ? '' : 's'}${c.thin ? ' · thin week' : ''}`;
              return (
                <g key={c.week}>
                  <title>{label}</title>
                  <line x1={x} x2={x} y1={y(c.high)} y2={y(c.low)} stroke={colour} strokeWidth="1.4" />
                  <rect
                    x={x - bodyW / 2}
                    y={top}
                    width={bodyW}
                    height={h}
                    fill={c.thin ? 'none' : colour}
                    stroke={colour}
                    strokeWidth="1.2"
                    strokeDasharray={c.thin ? '2 1.5' : undefined}
                  />
                  <rect x={x - bodyW / 2} y={H - PAD.bottom + 6 - vh} width={bodyW} height={vh} fill={colour} opacity="0.28" />
                </g>
              );
            })}

            {series.map((c, i) => {
              const show = series.length <= 10 || i % Math.ceil(series.length / 8) === 0 || i === series.length - 1;
              if (!show) return null;
              const x = PAD.left + step * i + step / 2;
              return (
                <text key={c.week} x={x} y={H - 8} textAnchor="middle" className="fill-current text-[9px] opacity-60">
                  {weekLabel(c.week).replace(/^\d\d/, '')}
                </text>
              );
            })}
          </svg>

          <p className="px-3 pb-1 text-[10.5px] leading-relaxed text-muted">
            {data.basis.statement}
            {data.basis.thinWeeks > 0 && ` ${data.basis.thinWeeks} week${data.basis.thinWeeks === 1 ? '' : 's'} with fewer than five sales are outlined, not filled.`}
          </p>
        </div>
      )}
    </section>
  );
}
