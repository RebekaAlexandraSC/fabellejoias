"use client";
import { useId, useState } from "react";
const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });

export function ComparisonChart({ title, description, data = [], first, second, lines = false }) {
  const id = useId();
  const [selected, setSelected] = useState(Math.max(0, data.length - 1));
  const active = data[Math.min(selected, data.length - 1)];
  const max = Math.max(1, ...data.flatMap(item => [Number(item.first), Number(item.second)]));
  const left = 58, right = 584, top = 20, bottom = 202;
  const step = (right - left) / Math.max(1, data.length);
  const x = i => left + step * (i + 0.5);
  const y = value => bottom - Number(value) / max * (bottom - top);
  const path = key => data.map((item, i) => `${i ? "L" : "M"}${x(i)},${y(item[key])}`).join(" ");
  const hasData = data.some(item => item.first > 0 || item.second > 0);
  return <section className="min-w-0 rounded-2xl border border-[#ebe8e5] bg-white p-5 sm:p-6">
    <h2 id={id} className="text-lg font-semibold text-[#292524]">{title}</h2>
    <p className="mt-1 text-sm leading-6 text-[#78716c]">{description}</p>
    <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#78716c]">
      {[first, second].map(serie => <span key={serie.label} className="inline-flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: serie.color }} />{serie.label}</span>)}
      <span className="text-[#a8a29e]">Valores em R$</span>
    </div>
    <div className="relative mt-3">
      <svg viewBox="0 0 600 240" className="block w-full" role="img" aria-labelledby={id}>
        <title>{`${title}. Use o seletor abaixo para consultar os valores de cada período.`}</title>
        {[0, max / 2, max].map(value => <g key={value}><line x1={left} x2={right} y1={y(value)} y2={y(value)} stroke="#eee9e6" strokeDasharray="4 4" /><text x={left - 8} y={y(value) + 4} textAnchor="end" className="text-[20px] sm:text-[14px]" fill="#918b87">{compact.format(value)}</text></g>)}
        {lines ? <>
          <path d={path("first")} fill="none" stroke={first.color} strokeWidth="2.5" strokeLinejoin="round" />
          <path d={path("second")} fill="none" stroke={second.color} strokeWidth="2.5" strokeLinejoin="round" />
        </> : data.map((item, i) => <g key={item.label} opacity={i === selected ? 1 : 0.75}>
          <rect x={x(i) - step * 0.29} y={y(item.first)} width={step * 0.25} height={bottom - y(item.first)} rx="3" fill={first.color} />
          <rect x={x(i) + step * 0.04} y={y(item.second)} width={step * 0.25} height={bottom - y(item.second)} rx="3" fill={second.color} />
        </g>)}
        {data.map((item, i) => <g key={item.label}>
          {i === selected && <line x1={x(i)} x2={x(i)} y1={top} y2={bottom} stroke="#d9cdc6" strokeDasharray="3 4" />}
          {(data.length <= 6 || i === 0 || i === data.length - 1 || ((i + 1) % 7 === 0 && i < data.length - 3)) && <text x={x(i)} y="225" textAnchor="middle" className="text-[20px] sm:text-[14px]" fill="#918b87">{item.shortLabel || item.label}</text>}
          <rect x={left + i * step} y={top} width={step} height={bottom - top} fill="transparent" onPointerMove={() => setSelected(i)} onClick={() => setSelected(i)}><title>{`${item.label}: ${first.label} ${money.format(item.first)}; ${second.label} ${money.format(item.second)}`}</title></rect>
        </g>)}
      </svg>
      {!hasData && <div className="pointer-events-none absolute inset-0 flex items-center justify-center"><p className="rounded-lg bg-white/95 px-4 py-2 text-sm text-[#918b87]">Sem movimentações neste período.</p></div>}
    </div>
    <div className="mt-2 rounded-xl bg-[#faf8f6] p-3">
      <label className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#78716c]">Detalhar período
        <select aria-label={`Detalhar período de ${title}`} value={selected} onChange={event => setSelected(Number(event.target.value))} className="max-w-full rounded-lg border border-[#e4dfdb] bg-white px-3 py-2 text-sm text-[#57534e]">
          {data.map((item, i) => <option key={item.label} value={i}>{item.label}</option>)}
        </select>
      </label>
      <div aria-live="polite" className="mt-3 grid grid-cols-2 gap-3 text-xs">
        {[first, second].map((serie, i) => <div key={serie.label} className="min-w-0"><p className="text-[#78716c]">{serie.label}</p><p className="mt-1 break-words text-sm font-semibold tabular-nums" style={{ color: serie.color }}>{money.format(active?.[i ? "second" : "first"] || 0)}</p></div>)}
      </div>
    </div>
  </section>;
}
