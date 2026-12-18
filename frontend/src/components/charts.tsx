import { useEffect, useMemo, useRef, useState } from 'react'
import { money } from '../lib/format'

/** Measures an element's width so charts draw at true pixel size (text never gets scaled down on phones). */
export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(640)
  useEffect(() => {
    if (!ref.current) return
    const el = ref.current
    const update = () => setWidth(Math.max(260, Math.round(el.getBoundingClientRect().width)))
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width]
}

export interface Price { id: string; priceCad: number; kind: 'SOLD' | 'ASKING'; observedAt: string }

const niceStep = (span: number, ticks: number) => {
  const raw = span / ticks
  const pow = 10 ** Math.floor(Math.log10(raw))
  const f = raw / pow
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * pow
}

/** Histogram of comparable prices, sold and asking stacked, with the likely range and the three prices that matter marked. */
export function PriceDistribution({ prices, asking, fair, low, high, max }: { prices: Price[]; asking: number | null; fair: number | null; low: number | null; high: number | null; max: number | null }) {
  const [box, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const h = 230
  const m = { l: 34, r: 10, t: 46, b: 30 }
  const model = useMemo(() => {
    const vals = [...prices.map((p) => p.priceCad), asking, fair, low, high, max].filter((x): x is number => x != null)
    if (prices.length < 2 || vals.length < 2) return null
    const step = niceStep(Math.max(...vals) - Math.min(...vals), 6)
    const lo = Math.floor((Math.min(...vals) * 0.97) / step) * step
    const hi = Math.ceil((Math.max(...vals) * 1.03) / step) * step
    const nBins = Math.max(6, Math.min(16, Math.round(Math.sqrt(prices.length) * 2)))
    const bw = (hi - lo) / nBins
    const bins = Array.from({ length: nBins }, (_, i) => ({ from: lo + i * bw, to: lo + (i + 1) * bw, sold: 0, asking: 0 }))
    prices.forEach((p) => { const i = Math.min(nBins - 1, Math.max(0, Math.floor((p.priceCad - lo) / bw))); bins[i][p.kind === 'SOLD' ? 'sold' : 'asking']++ })
    const top = Math.max(...bins.map((b) => b.sold + b.asking))
    const ticks: number[] = []
    for (let t = lo; t <= hi + 1e-6; t += step) ticks.push(t)
    return { lo, hi, bins, top, ticks, step }
  }, [prices, asking, fair, low, high, max])
  if (!model) return null
  const pw = width - m.l - m.r
  const ph = h - m.t - m.b
  const x = (v: number) => m.l + ((v - model.lo) / (model.hi - model.lo)) * pw
  const y = (c: number) => m.t + ph - (c / model.top) * ph
  const every = pw < 420 ? 2 : 1
  const yStep = Math.max(1, Math.ceil(model.top / 4))
  const raw: [string, number | null, string][] = [['Pay at most', max, 'var(--color-good)'], ['Fair value', fair, 'var(--color-slate-900)'], ['Asking', asking, 'var(--color-brand-600)']]
  const marks = raw.flatMap(([label, v, colour]) => (v == null ? [] : [{ label, v, colour }])).sort((a, b) => a.v - b.v)
  // Stagger labels into two rows when they would collide.
  const rows = marks.map((mk, i) => (i > 0 && x(mk.v) - x(marks[i - 1].v) < 96 ? 1 : 0))
  const bar = hover != null ? model.bins[hover] : null
  return (
    <figure className="relative min-w-0"><div ref={box} className="w-full min-w-0 overflow-hidden">
      <svg width={width} height={h} role="img" aria-label={`Histogram of ${prices.length} comparable prices from ${money(model.lo)} to ${money(model.hi)}. Pay at most ${money(max)}, fair value ${money(fair)}, asking ${money(asking)}.`} className="block overflow-visible text-slate-500 dark:text-slate-400">
        {Array.from({ length: Math.floor(model.top / yStep) + 1 }, (_, i) => i * yStep).map((c) => (
          <g key={c}><line x1={m.l} x2={width - m.r} y1={y(c)} y2={y(c)} stroke="currentColor" strokeOpacity={c === 0 ? 0.5 : 0.14} /><text x={m.l - 6} y={y(c) + 4} textAnchor="end" fontSize="11" fill="currentColor">{c}</text></g>
        ))}
        {low != null && high != null && <rect x={x(low)} y={m.t} width={Math.max(2, x(high) - x(low))} height={ph} fill="var(--color-brand-500)" fillOpacity="0.12" />}
        {model.bins.map((b, i) => {
          const bx = x(b.from) + 1
          const bw = Math.max(1, x(b.to) - x(b.from) - 2)
          return (
            <g key={i} tabIndex={0} role="img" aria-label={`${money(b.from)} to ${money(b.to)}: ${b.sold} sold, ${b.asking} asking`}
              onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} className="outline-none [&:focus-visible>rect:first-child]:stroke-brand-600 [&:focus-visible>rect:first-child]:stroke-2">
              <rect x={bx} y={m.t} width={bw} height={ph} fill="transparent" stroke="none" />
              {b.sold > 0 && <rect x={bx} y={y(b.sold)} width={bw} height={ph - (y(b.sold) - m.t)} rx="2" fill="var(--color-slate-800)" className="dark:fill-slate-200" opacity={hover === null || hover === i ? 1 : 0.55} />}
              {b.asking > 0 && <rect x={bx} y={y(b.sold + b.asking)} width={bw} height={y(b.sold) - y(b.sold + b.asking)} rx="2" fill="var(--color-brand-300)" stroke="var(--color-brand-600)" strokeWidth="1" strokeDasharray="3 2" opacity={hover === null || hover === i ? 1 : 0.55} />}
            </g>
          )
        })}
        {model.ticks.map((t, i) => i % every === 0 && <text key={t} x={x(t)} y={h - 8} textAnchor="middle" fontSize="11" fill="currentColor">${Math.round(t)}</text>)}
        {marks.map(({ label, v, colour }, i) => (
          <g key={label}>
            <line x1={x(v)} x2={x(v)} y1={m.t - 6 - (rows[i] ? 0 : 0)} y2={h - m.b} stroke={colour} strokeWidth="2" strokeDasharray={label === 'Fair value' ? '0' : '0'} />
            <text x={Math.min(width - 40, Math.max(m.l + 30, x(v)))} y={rows[i] ? 12 : 28} textAnchor="middle" fontSize="11.5" fontWeight="600" fill={colour} className={label === 'Fair value' ? 'dark:fill-white' : ''}>{label} {money(v)}</text>
          </g>
        ))}
      </svg></div>
      {bar && (
        <div role="status" className="pointer-events-none absolute z-10 rounded-lg bg-slate-900 px-3 py-2 text-xs text-white shadow-lg dark:bg-slate-100 dark:text-slate-900" style={{ left: Math.min(width - 150, Math.max(0, x((bar.from + bar.to) / 2) - 70)), top: 2 }}>
          <p className="num font-semibold">{money(bar.from)} – {money(bar.to)}</p>
          <p>{bar.sold} sold · {bar.asking} asking</p>
        </div>
      )}
      <figcaption className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-sm bg-slate-800 dark:bg-slate-200" />Sold</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-sm border border-dashed border-brand-600 bg-brand-300" />Asking</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-4 rounded-sm bg-brand-500/20" />Likely range</span>
        <span>Number of comparable prices per price band</span>
      </figcaption>
    </figure>
  )
}

export interface Step { label: string; delta: number; note?: string }

/** Market baseline to fair value to the most you should pay, one bar per adjustment, so each dollar can be traced. */
export function Waterfall({ baseline, steps, fair, max }: { baseline: number; steps: Step[]; fair: number; max: number | null }) {
  let run = baseline
  const rows = steps.map((st) => { const from = run; run += st.delta; return { ...st, from, to: run } })
  const hasMax = max != null && Math.abs(max - fair) >= 0.5
  const points = [baseline, fair, ...(hasMax ? [max!] : []), ...rows.flatMap((r) => [r.from, r.to])]
  const lo = Math.floor((Math.min(...points) * 0.92) / 10) * 10
  const hi = Math.ceil((Math.max(...points) * 1.02) / 10) * 10
  const pos = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`
  const w = (a: number, b: number) => `${(Math.abs(b - a) / (hi - lo)) * 100}%`
  const grid = 'grid grid-cols-[minmax(6.5rem,12rem)_1fr_4.5rem] items-center gap-3 py-1.5'
  const Total = ({ label, value, strong = false }: { label: string; value: number; strong?: boolean }) => (
    <li className={grid}>
      <span className={`text-sm ${strong ? 'font-semibold' : 'font-medium'}`}>{label}</span>
      <span className="relative h-6" aria-hidden="true"><span className={`absolute inset-y-0 left-0 rounded ${strong ? 'bg-brand-600' : 'bg-slate-800 dark:bg-slate-200'}`} style={{ width: pos(value) }} /></span>
      <span className="num text-right text-sm font-semibold">{money(value)}</span>
    </li>
  )
  const Delta = ({ label, from, to, note }: { label: string; from: number; to: number; note?: string }) => (
    <li className={grid} title={note}>
      <span className="text-sm text-slate-700 dark:text-slate-300">{label}</span>
      <span className="relative h-6" aria-hidden="true">
        <span className="absolute inset-y-1 border-l border-dashed border-slate-300 dark:border-slate-700" style={{ left: pos(from) }} />
        <span className={`absolute inset-y-0.5 rounded-sm ${to >= from ? 'bg-good' : 'bg-bad'}`} style={{ left: pos(Math.min(from, to)), width: w(from, to), minWidth: 3 }} />
      </span>
      <span className={`num text-right text-sm font-medium ${to >= from ? 'text-good dark:text-[#7fd3a1]' : 'text-bad dark:text-[#f2a39d]'}`}>{to >= from ? '+' : '−'}{money(Math.abs(to - from))}</span>
    </li>
  )
  return (
    <div>
      <ol className="divide-y divide-slate-200/70 dark:divide-slate-800" aria-label="Steps from market baseline to the most you should pay">
        <Total label="Market baseline" value={baseline} />
        {rows.map((r) => <Delta key={r.label} label={r.label} from={r.from} to={r.to} note={r.note} />)}
        <Total label="Fair value" value={fair} />
        {hasMax && <Delta label="Allowance for unverified checks" from={fair} to={max!} note="Lowers the most you should pay until the critical checks are done" />}
        {hasMax && <Total label="Pay at most" value={max!} strong />}
      </ol>
      <p className="mt-2 text-xs text-slate-500">Bars start at {money(lo)}, not at zero, so the adjustments are readable. Green raises the value, red lowers it.</p>
    </div>
  )
}
