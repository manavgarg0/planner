// Hand-built SVG bar chart. Each column has a hover target that carries a tooltip (data-tip).
import type { ReactNode } from 'react';
import { numFmt } from '../lib/format';

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
/** A bar with rounded top corners, anchored to the baseline. */
const barPath = (x: number, y: number, w: number, h: number) => {
  if (h <= 0) return '';
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
};
interface Series { name: string; color: string; values: number[] }
interface Props { labels: string[]; series: Series[]; tips: string[]; h?: number; fmt?: (v: number) => string; every?: number; emptyText?: string }

export function BarChart({ labels, series, tips, h = 160, fmt = numFmt, every = 1, emptyText = 'Nothing logged for this period yet.' }: Props) {
  const W = 640, L = 44, B = 20, T = 8, plotH = h - B - T, plotW = W - L;
  const peak = Math.max(0, ...series.flatMap(s => s.values.map(v => v || 0)));
  if (!peak) return <div className="chart-empty" style={{ height: h }}>{emptyText}</div>;
  const max = niceMax(peak), n = labels.length, slot = plotW / n, gap = 2;
  const groupW = Math.min(slot * 0.72, series.length * 22);
  const bw = Math.max(1.5, (groupW - gap * (series.length - 1)) / series.length);
  const y = (v: number) => T + plotH - (v / max) * plotH;
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${h}`} role="img" aria-label={`${series.map(s => s.name).join(' and ')} chart`}>
      <g className="grid">{[0, 0.5, 1].map(k => <g key={k}><line x1={L} x2={W} y1={y(max * k)} y2={y(max * k)} /><text x={L - 6} y={y(max * k) + 4} textAnchor="end">{fmt(max * k)}</text></g>)}</g>
      {labels.map((lab, i) => {
        const x0 = L + i * slot + (slot - groupW) / 2;
        return <g key={i}>
          {series.map((s, si) => { const v = s.values[i] || 0, yy = y(v); return <path key={si} d={barPath(x0 + si * (bw + gap), yy, bw, T + plotH - yy)} fill={s.color} />; })}
          {i % every === 0 ? <text x={L + i * slot + slot / 2} y={h - 4} textAnchor="middle">{lab}</text> : null}
          <rect className="hit" x={L + i * slot} y={T} width={slot} height={plotH} data-tip={tips[i]} />
        </g>;
      })}
    </svg>
  );
}
export function Legend({ items }: { items: [ReactNode, string][] }) {
  return <div className="legend">{items.map(([n, c], i) => <span key={i}><i style={{ background: c }} />{n}</span>)}</div>;
}
