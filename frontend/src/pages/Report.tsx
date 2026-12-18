import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Badge, Button, Card, ErrorNotice, Loading, Meter, Notice, ProductVisual, ScoreRing, Stat, type Tone } from '../components/ui'
import { api } from '../lib/api'
import { money, specLabel, titleCase } from '../lib/format'
import type { Report } from '../lib/types'

const severity: Record<string, Tone> = { HIGH: 'bad', MEDIUM: 'warn', LOW: 'neutral' }

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button variant="secondary" className="no-print" onClick={async () => {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }}>{copied ? 'Copied' : 'Copy'}</Button>
  )
}

interface Obs { id: string; priceCad: number; grade: string; kind: 'SOLD' | 'ASKING'; dataset: string; observedAt: string; source: string; url: string | null }

/** Every comparable price on one line, with the asking price, fair value and the most to pay marked on it. */
function PriceStrip({ prices, asking, fair, low, high, max }: { prices: Obs[]; asking: number | null; fair: number | null; low: number | null; high: number | null; max: number | null }) {
  const values = [...prices.map((p) => p.priceCad), asking, fair, low, high, max].filter((x): x is number => x != null)
  if (values.length < 2) return null
  const lo = Math.min(...values) * 0.95
  const hi = Math.max(...values) * 1.05
  const x = (value: number) => ((value - lo) / (hi - lo)) * 100
  const marks = [['Pay at most', max, 'var(--color-good)'], ['Fair value', fair, 'currentColor'], ['Asking', asking, 'var(--color-brand-600)']] as const
  return (
    <figure className="mt-5">
      <figcaption className="sr-only">Comparable prices from {money(Math.min(...prices.map((p) => p.priceCad)))} to {money(Math.max(...prices.map((p) => p.priceCad)))}, with asking price, fair value and the most to pay marked.</figcaption>
      <div className="relative h-16" aria-hidden="true">
        {low != null && high != null && <div className="absolute top-6 h-4 bg-slate-200 dark:bg-slate-800" style={{ left: `${x(low)}%`, width: `${x(high) - x(low)}%` }} />}
        <div className="absolute left-0 right-0 top-8 h-px bg-slate-300 dark:bg-slate-700" />
        {prices.map((p) => (
          <span key={p.id} className={`absolute top-[1.8rem] size-2.5 -translate-x-1/2 rounded-full border ${p.kind === 'SOLD' ? 'border-slate-700 bg-slate-700 dark:border-slate-300 dark:bg-slate-300' : 'border-slate-500 bg-slate-50 dark:bg-slate-950'}`} style={{ left: `${x(p.priceCad)}%` }} title={`${p.kind === 'SOLD' ? 'Sold' : 'Asking'} ${money(p.priceCad)}`} />
        ))}
        {marks.map(([label, value, colour], i) => value != null && (
          <div key={label} className="absolute top-0 -translate-x-1/2 text-center" style={{ left: `${Math.min(96, Math.max(4, x(value)))}%`, color: colour }}>
            <div className="num whitespace-nowrap text-[0.6875rem] font-semibold">{label}</div>
            <div className="mx-auto h-12 w-px" style={{ background: colour, marginTop: i === 1 ? 0 : 0 }} />
          </div>
        ))}
      </div>
      <p className="flex flex-wrap gap-x-4 text-xs text-slate-500">
        <span><span className="mr-1 inline-block size-2 rounded-full bg-slate-700 dark:bg-slate-300" />sold</span>
        <span><span className="mr-1 inline-block size-2 rounded-full border border-slate-500" />asking</span>
        <span><span className="mr-1 inline-block h-2 w-3 bg-slate-200 align-middle dark:bg-slate-800" />likely range</span>
      </p>
    </figure>
  )
}

function useComparables(report: Report) {
  const q = useQuery({ queryKey: ['observations', report.product.id], queryFn: () => api<{ items: Obs[] }>(`/products/${report.product.id}/observations?limit=200`) })
  const rows = (q.data?.items ?? []).filter((o) => o.dataset === report.listing.dataset)
  return { rows, loading: q.isLoading }
}

export function ReportView({ report }: { report: Report }) {
  const { valuation: v, deal, negotiation: n, product } = report
  const name = `${product.brand} ${product.model}${product.specs.vramGb ? ` ${product.specs.vramGb} GB` : ''}`
  const { rows: comps } = useComparables(report)
  const priced = v.status === 'OK'
  const gap = v.differenceCad
  const headline = !priced ? 'Not enough evidence to price this' : gap == null ? deal.verdict
    : gap > 0 ? `${money(gap)} above fair value` : `${money(-gap)} below fair value`
  return (
    <article className="space-y-8">
      <header className="grid gap-6 sm:grid-cols-[1fr_auto] sm:items-start">
        <div className="flex gap-4">
          <ProductVisual category={product.category} className="hidden w-28 shrink-0 sm:block" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="eyebrow">{titleCase(product.category)}</span>
              {report.listing.dataset === 'DEMO' && <Badge tone="warn">Demo data: not real prices</Badge>}
              {deal.provisional && deal.score != null && <Badge tone="warn">Provisional</Badge>}
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{name}</h1>
            {report.listing.title && <p className="mt-1 truncate text-sm text-slate-500">Listing: {report.listing.title}</p>}
            <p className="mt-3 text-lg font-medium">{deal.verdict}</p>
            <p className="text-sm text-slate-600 dark:text-slate-400">Asking {money(report.askingCad)} · {headline}</p>
          </div>
        </div>
        <ScoreRing score={deal.score} />
      </header>
      {deal.caps.map((c) => <Notice key={c} tone="bad">{c}</Notice>)}

      <section aria-labelledby="value" className="border-y border-slate-300 py-5 dark:border-slate-700">
        <h2 id="value" className="sr-only">Valuation</h2>
        {!priced ? (
          <Notice tone="warn">
            <p className="font-semibold">Not enough market data to price this.</p>
            {v.notes.map((note) => <p key={note}>{note}</p>)}
            <Link className="mt-2 inline-block font-semibold underline" to={`/collect?product=${product.id}`}>Add prices you have found for this product</Link>
          </Notice>
        ) : (
          <>
            <dl className="grid grid-cols-3 gap-4">
              <Stat label="Asking" value={money(report.askingCad)} />
              <Stat label="Fair value" value={money(v.fairValueCad)} note={`Range ${money(v.lowCad)} – ${money(v.highCad)}`} />
              <Stat className="border-l-2 border-brand-600 pl-4" label="Pay at most" value={money(v.maxRecommendedCad)} big note="Includes the risk of what is unverified" />
            </dl>
            <PriceStrip prices={comps.slice(0, 60)} asking={report.askingCad} fair={v.fairValueCad} low={v.lowCad} high={v.highCad} max={v.maxRecommendedCad} />
          </>
        )}
      </section>

      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-8">
          {priced && (
            <Card title="Why this value">
              {v.evidence && (
                <p className="mb-3 text-sm" data-testid="evidence">
                  Based on {v.evidence.sold} sold and {v.evidence.asking} asking price{v.evidence.asking === 1 ? '' : 's'}
                  {v.evidence.auction > 0 && <> ({v.evidence.auction} government auction{v.evidence.auction === 1 ? '' : 's'})</>},
                  {' '}seen {v.evidence.oldest === v.evidence.newest ? v.evidence.oldest : `${v.evidence.oldest} to ${v.evidence.newest}`}.
                  {' '}<Link className="underline" to={`/collect?product=${product.id}`}>Add more prices</Link>
                </p>
              )}
              {v.evidence?.historical && <div className="mb-3"><Notice tone="warn">This estimate rests on older sales only. Treat it as a rough guide and add current prices.</Notice></div>}
              <p className="mb-1 text-sm">Confidence: <strong>{titleCase(v.confidenceLevel)}</strong> <span className="num">({Math.round(v.confidence * 100)}%)</span> from {v.comparableCount} comparables</p>
              <Meter label="Valuation confidence" value={Math.round(v.confidence * 100)} />
              {v.adjustments.length > 0 && (
                <table className="spec-table mt-4">
                  <caption className="sr-only">Adjustments to the market baseline</caption>
                  <tbody>
                    {v.adjustments.map((a) => (
                      <tr key={a.code}>
                        <th scope="row">{a.label}<span className="block text-xs text-slate-500">{a.explanation}</span></th>
                        <td className="num whitespace-nowrap text-right">{a.amountCad > 0 ? '+' : '−'}{money(Math.abs(a.amountCad))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <ul className="mt-3 list-disc pl-5 text-xs text-slate-500">{v.notes.map((note) => <li key={note}>{note}</li>)}</ul>
              {comps.length > 0 && (
                <details className="mt-4">
                  <summary className="cursor-pointer text-sm font-medium">Comparable prices ({comps.length})</summary>
                  <div className="mt-2 max-h-72 overflow-auto">
                    <table className="spec-table">
                      <caption className="sr-only">Comparable prices, newest first</caption>
                      <thead><tr><th scope="col">Date</th><th scope="col">Type</th><th scope="col">Condition</th><th scope="col">Source</th><th scope="col" className="text-right">Price</th></tr></thead>
                      <tbody>
                        {comps.slice(0, 60).map((o) => (
                          <tr key={o.id}><td className="num whitespace-nowrap">{o.observedAt.slice(0, 10)}</td><td>{o.kind === 'SOLD' ? 'Sold' : 'Asking'}</td><td>{titleCase(o.grade)}</td>
                            <td className="max-w-56 truncate text-xs">{o.source}</td><td className="num text-right">{money(o.priceCad)}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              )}
            </Card>
          )}

          <Card title="Negotiate">
            {n.targetCad != null && (
              <dl className="mb-4 grid grid-cols-3 gap-4">
                <Stat label="Open with" value={money(n.openingOfferCad)} />
                <Stat label="Aim for" value={money(n.targetCad)} />
                <Stat label="Walk away above" value={money(n.maximumCad)} />
              </dl>
            )}
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {n.messages.map((m) => (
                <li key={m} className="flex items-start gap-3 py-2.5 text-sm"><span className="flex-1">{m}</span><CopyButton text={m} /></li>
              ))}
            </ul>
            <ul className="mt-3 list-disc pl-5 text-xs text-slate-500">{n.justification.map((j) => <li key={j}>{j}</li>)}</ul>
          </Card>
        </div>

        <div className="space-y-8">
          <Card title="Risk indicators">
            {report.risks.length === 0 ? <p className="text-sm text-slate-600 dark:text-slate-400">No indicators detected. That does not mean the listing is safe: inspect before paying.</p> : (
              <ul className="space-y-3">
                {report.risks.map((r) => (
                  <li key={r.code}><Badge tone={severity[r.severity]}>{titleCase(r.severity)}</Badge> <strong className="text-sm">{r.title}</strong><p className="text-sm text-slate-600 dark:text-slate-400">{r.explanation}</p></li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Inspect before you pay" actions={<Link className="no-print rounded-md bg-slate-900 px-3 py-1 text-xs font-medium text-white dark:bg-slate-100 dark:text-slate-900" to={`/reports/${report.id}/inspect`}>Start inspection</Link>}>
            <ul className="divide-y divide-slate-200 text-sm dark:divide-slate-800">
              {report.checklist.map((c) => {
                const state = report.condition.findings[c.key]?.state ?? 'UNKNOWN'
                return <li key={c.key} className="flex items-center justify-between gap-2 py-1.5"><span>{c.label}</span><Badge tone={state === 'OK' ? 'good' : state === 'FAULT' ? 'bad' : 'neutral'}>{state === 'OK' ? 'Passes' : state === 'FAULT' ? 'Fails' : 'Unverified'}</Badge></li>
              })}
            </ul>
            {n.questions.length > 0 && (
              <details className="mt-3 text-sm"><summary className="cursor-pointer font-medium">Questions for the seller</summary><ul className="mt-2 list-disc pl-5">{n.questions.map((q) => <li key={q}>{q}</li>)}</ul></details>
            )}
          </Card>

          <Card title="Faster for similar money">
            {report.alternatives.length === 0 ? <p className="text-sm text-slate-600 dark:text-slate-400">No comparably priced, faster product has enough price data.</p> : (
              <table className="spec-table">
                <caption className="sr-only">Alternatives by performance relative to this product</caption>
                <thead><tr><th scope="col">Product</th><th scope="col" className="text-right">Price</th><th scope="col" className="text-right">Speed</th></tr></thead>
                <tbody>
                  <tr><th scope="row" className="text-slate-900 dark:text-slate-100">This one</th><td className="num text-right">{money(report.askingCad)}</td><td className="num text-right">100%</td></tr>
                  {report.alternatives.map((a) => (
                    <tr key={a.productId}>
                      <th scope="row"><Link className="text-slate-900 underline-offset-2 hover:underline dark:text-slate-100" to={`/compare?ids=${product.id},${a.productId}`}>{a.name}</Link></th>
                      <td className="num text-right">{money(a.priceCad)}</td><td className="num text-right">{Math.round(a.relativePerformance * 100)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="mt-2 text-xs text-slate-500">Speed is a theoretical specification index, not a benchmark.</p>
          </Card>
        </div>
      </div>

      <details className="border-t border-slate-300 pt-3 dark:border-slate-700">
        <summary className="cursor-pointer text-sm font-semibold">How the score is built</summary>
        <ul className="mt-3 grid gap-x-10 gap-y-3 sm:grid-cols-2">
          {deal.components.map((c) => (
            <li key={c.key}>
              <div className="mb-1 flex justify-between text-sm"><span>{c.label} <span className="text-xs text-slate-500">weight {c.weight}</span></span><span className="num font-semibold">{c.points ?? 'not scored'}</span></div>
              {c.points != null && <Meter label={c.label} value={c.points} />}
              <p className="mt-0.5 text-xs text-slate-500">{c.explanation}</p>
            </li>
          ))}
        </ul>
      </details>

      <details className="border-t border-slate-300 pt-3 dark:border-slate-700">
        <summary className="cursor-pointer text-sm font-semibold">Specifications and sources</summary>
        <dl className="mt-3 grid grid-cols-1 gap-x-8 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(product.specs).filter(([, value]) => typeof value !== 'object').map(([key, value]) => (
            <div key={key} className="flex justify-between gap-2 border-b border-slate-200 py-1 dark:border-slate-800"><dt className="text-slate-500">{specLabel(key)}</dt><dd className="num">{String(value)}</dd></div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-slate-500">
          Specifications: <a className="underline" href={product.source.url} rel="noreferrer" target="_blank">{product.source.name}</a> ({product.source.license}), retrieved {product.source.retrieved}.
          Comparables: {(report.provenance.comparables as string[] | undefined)?.join(', ') || 'none'}. Method {v.method}; score {deal.version}.
          Report version {report.version}, {new Date(report.createdAt).toLocaleString()}.
        </p>
      </details>
    </article>
  )
}

export function ReportPage() {
  const { id } = useParams()
  const report = useQuery({ queryKey: ['report', id], queryFn: () => api<Report>(`/reports/${id}`) })
  const watch = useMutation({
    mutationFn: (r: Report) => api('/watchlist', { method: 'POST', json: { productId: r.product.id, reportId: r.id, targetPriceCad: r.negotiation.targetCad, dataset: r.listing.dataset } }),
  })
  if (report.isLoading) return <Loading label="Loading report" />
  if (!report.data) return <ErrorNotice error={report.error} />
  return (
    <>
      <div className="no-print mb-5 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => window.print()}>Print or save as PDF</Button>
        <a className="rounded-md border border-slate-300 px-3.5 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800" href={`/api/v1/reports/${id}/export`}>Download JSON</a>
        <Button variant="secondary" disabled={watch.isPending || watch.isSuccess} onClick={() => watch.mutate(report.data)}>{watch.isSuccess ? 'Watching' : 'Watch this listing'}</Button>
      </div>
      <ErrorNotice error={watch.error} />
      <ReportView report={report.data} />
    </>
  )
}
