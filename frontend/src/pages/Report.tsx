import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PriceDistribution, Waterfall } from '../components/charts'
import { Icon } from '../components/icons'
import { ProductTile } from '../components/Illustration'
import { Badge, Button, Card, ErrorNotice, Loading, Meter, Notice, ScoreRing, Stat, type Tone } from '../components/ui'
import { api } from '../lib/api'
import { money, specLabel, titleCase } from '../lib/format'
import type { Report } from '../lib/types'

const severity: Record<string, Tone> = { HIGH: 'bad', MEDIUM: 'warn', LOW: 'neutral' }

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button variant="secondary" icon={copied ? 'check' : 'copy'} className="no-print shrink-0" onClick={async () => {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }}>{copied ? 'Copied' : label}</Button>
  )
}

interface Obs { id: string; priceCad: number; grade: string; kind: 'SOLD' | 'ASKING'; dataset: string; observedAt: string; source: string; url: string | null }

function useComparables(report: Report) {
  const q = useQuery({ queryKey: ['observations', report.product.id], queryFn: () => api<{ items: Obs[] }>(`/products/${report.product.id}/observations?limit=200`) })
  const rows = (q.data?.items ?? []).filter((o) => o.dataset === report.listing.dataset)
  return { rows, loading: q.isLoading }
}

type Tone2 = 'good' | 'warn' | 'bad' | 'neutral'
const TONE_BAR: Record<Tone2, string> = { good: 'bg-good', warn: 'bg-warn', bad: 'bg-bad', neutral: 'bg-slate-400' }

/** One purchasing recommendation from the numbers, with an explanation wherever the verdict, score and maximum price seem to disagree. */
function recommend(report: Report): { tone: Tone2; headline: string; lines: string[] } {
  const { valuation: v, deal } = report
  const asking = report.askingCad
  const max = v.maxRecommendedCad
  const fair = v.fairValueCad
  if (v.status !== 'OK' || fair == null || max == null) return { tone: 'neutral', headline: 'Not enough evidence to recommend a price', lines: ['Add prices you have found for this product and the valuation will update.'] }
  if (asking == null) return { tone: 'neutral', headline: `Pay at most ${money(max)}`, lines: ['No asking price was given, so there is no verdict on this listing.'] }
  const lines: string[] = []
  const pricePoints = deal.components.find((c) => /price/i.test(c.label))?.points
  const unverified = v.notes.find((n) => /unverified/i.test(n))
  let tone: Tone2
  let headline: string
  if (asking <= max) {
    tone = 'good'
    headline = `Worth buying at ${money(asking)}`
    lines.push(`The asking price is ${money(max - asking)} under the most you should pay (${money(max)}).`)
  } else if (asking <= fair) {
    tone = 'warn'
    headline = 'Fair price, but check it in person first'
    lines.push(`${money(asking)} is below the fair value (${money(fair)}) but ${money(asking - max)} above the most you should pay (${money(max)}).`)
    if (unverified) lines.push(`${unverified} Verifying them can raise that maximum.`)
  } else {
    tone = asking > fair * 1.25 ? 'bad' : 'warn'
    headline = tone === 'bad' ? `Overpriced by ${money(asking - fair)}: negotiate or walk away` : `Slightly above fair value: negotiate`
    lines.push(`${money(asking)} is ${money(asking - fair)} above the fair value (${money(fair)}) and ${money(asking - max)} above the most you should pay (${money(max)}).`)
  }
  if (deal.score != null && deal.score >= 60 && asking > max) {
    lines.push(`Why “${deal.verdict}” at ${deal.score}/100? The score also rewards condition, warranty and low risk${pricePoints != null ? `; the price alone scores ${pricePoints}/100` : ''}. The maximum price is stricter: it only counts what is verified.`)
  } else if (deal.score != null && deal.score < 45 && asking <= max) {
    lines.push(`The price is acceptable but the score is ${deal.score}/100 because of non-price factors (see the breakdown below).`)
  }
  deal.caps.forEach((c) => lines.push(c))
  return { tone, headline, lines }
}

export function ReportView({ report }: { report: Report }) {
  const { valuation: v, deal, negotiation: n, product } = report
  const name = `${product.brand} ${product.model}${product.specs.vramGb ? ` ${product.specs.vramGb} GB` : ''}`
  const { rows: comps } = useComparables(report)
  const priced = v.status === 'OK'
  const rec = recommend(report)
  const keySpecs = Object.entries(product.specs).filter(([k, x]) => typeof x === 'number' && !['launchDate'].includes(k)).slice(0, 5)
  const verified = report.checklist.filter((c) => report.condition.findings[c.key]?.state === 'OK').length
  const prices = comps.slice(0, 80).map((o) => ({ id: o.id, priceCad: o.priceCad, kind: o.kind, observedAt: o.observedAt }))
  const checklistText = `Inspection checklist: ${name}\n` + report.checklist.map((c) => `[ ] ${c.label}${c.critical ? ' (critical)' : ''}: ${c.howToCheck}`).join('\n')
  return (
    <article className="space-y-6">
      <section className="surface animate-rise overflow-hidden bg-gradient-to-br from-white via-white to-brand-50/60 dark:from-slate-900 dark:via-slate-900 dark:to-brand-900/20">
        <div className="grid gap-6 p-5 sm:p-7 md:grid-cols-[11rem_1fr] xl:grid-cols-[11rem_1fr_auto] xl:items-center">
          <div>
            <ProductTile category={product.category} className="aspect-[4/3] w-full max-w-52" />
            <p className="mt-1.5 text-[0.6875rem] text-slate-500">Category illustration, not a photo of this model</p>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{titleCase(product.category)}</Badge>
              {report.listing.dataset === 'DEMO' && <Badge tone="warn">Demo data: not real prices</Badge>}
              {deal.provisional && deal.score != null && <Badge tone="warn">Provisional</Badge>}
            </div>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">{name}</h1>
            {report.listing.title && <p className="mt-1 truncate text-sm text-slate-500">From the listing: {report.listing.title}</p>}
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Key specifications">
              {keySpecs.map(([k, x]) => <li key={k} className="rounded-lg border border-slate-200 bg-white/70 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800/60"><span className="text-slate-500">{specLabel(k)}</span> <span className="num font-semibold">{String(x)}</span></li>)}
            </ul>
          </div>
          <div className="md:col-span-2 xl:col-span-1"><ScoreRing score={deal.score} size={128} label={deal.verdict} /></div>
        </div>

        <div className={`border-t border-slate-200 bg-white/70 p-5 sm:px-7 dark:border-slate-800 dark:bg-slate-900/60`}>
          <div className="grid gap-5 lg:grid-cols-[1.2fr_1.6fr] lg:items-center">
            <div className="flex gap-3">
              <span className={`mt-1 w-1.5 shrink-0 rounded-full ${TONE_BAR[rec.tone]}`} aria-hidden="true" />
              <div>
                <p className="eyebrow">Our recommendation · {deal.verdict}</p>
                <p className="mt-0.5 text-xl font-semibold tracking-tight">{rec.headline}</p>
                <div className="mt-1.5 space-y-1.5 text-sm text-slate-600 dark:text-slate-400">{rec.lines.map((l) => <p key={l}>{l}</p>)}</div>
              </div>
            </div>
            {priced ? (
              <dl className="grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-4">
                <Stat label="Asking" value={money(report.askingCad)} />
                <Stat label="Fair value" value={money(v.fairValueCad)} note={`${money(v.lowCad)} – ${money(v.highCad)}`} />
                <Stat className="rounded-xl bg-brand-50 p-2.5 ring-1 ring-brand-100 dark:bg-brand-900/30 dark:ring-brand-900" label="Pay at most" value={money(v.maxRecommendedCad)} />
                <Stat label="Confidence" value={`${Math.round(v.confidence * 100)}%`} note={`${titleCase(v.confidenceLevel)} · ${v.comparableCount} prices`} />
              </dl>
            ) : (
              <Notice tone="warn">
                <p className="font-semibold">Not enough market data to price this.</p>
                {v.notes.map((note) => <p key={note}>{note}</p>)}
                <Link className="mt-2 inline-flex items-center gap-1 font-semibold underline" to={`/collect?product=${product.id}`}>Add prices you have found for this product<Icon name="arrow" size={14} /></Link>
              </Notice>
            )}
          </div>
        </div>
      </section>

      {priced && (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-6">
            <Card title="Where the asking price sits" icon="chart" className="animate-rise">
              <p className="mb-2 text-sm text-slate-600 dark:text-slate-400">Every comparable price we have, grouped into price bands. The shaded band is the likely range for this condition.</p>
              <PriceDistribution prices={prices} asking={report.askingCad} fair={v.fairValueCad} low={v.lowCad} high={v.highCad} max={v.maxRecommendedCad} />
              {v.evidence && (
                <p className="mt-3 text-sm" data-testid="evidence">
                  Based on {v.evidence.sold} sold and {v.evidence.asking} asking price{v.evidence.asking === 1 ? '' : 's'}
                  {v.evidence.auction > 0 && <> ({v.evidence.auction} government auction{v.evidence.auction === 1 ? '' : 's'})</>},
                  {' '}seen {v.evidence.oldest === v.evidence.newest ? v.evidence.oldest : `${v.evidence.oldest} to ${v.evidence.newest}`}.
                  {' '}<Link className="underline" to={`/collect?product=${product.id}`}>Add more prices</Link>
                </p>
              )}
              {v.evidence?.historical && <div className="mt-3"><Notice tone="warn">This estimate rests on older sales only. Treat it as a rough guide and add current prices.</Notice></div>}
              <div className="mt-3 flex items-center gap-3 text-sm"><span className="shrink-0">Confidence <strong>{titleCase(v.confidenceLevel)}</strong> <span className="num">({Math.round(v.confidence * 100)}%)</span></span><div className="flex-1"><Meter label="Valuation confidence" value={Math.round(v.confidence * 100)} /></div></div>
            </Card>

            <Card title="How the fair value is built" icon="layers">
              {v.marketBaselineCad != null && v.fairValueCad != null
                ? <Waterfall baseline={v.marketBaselineCad} steps={v.adjustments.map((a) => ({ label: a.label.replace(/^Overall condition: /, 'Condition: ').replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase()), delta: a.amountCad, note: a.explanation }))} fair={v.fairValueCad} max={v.maxRecommendedCad} />
                : <ul className="text-sm">{v.adjustments.map((a) => <li key={a.code}>{a.label}: {a.amountCad > 0 ? '+' : '−'}{money(Math.abs(a.amountCad))}</li>)}</ul>}
              <ul className="mt-3 space-y-1 text-xs text-slate-500">{v.notes.map((note) => <li key={note} className="flex gap-1.5"><Icon name="info" size={13} className="mt-px" />{note}</li>)}</ul>
              {comps.length > 0 && (
                <details className="group mt-4 rounded-lg border border-slate-200 dark:border-slate-800">
                  <summary className="flex cursor-pointer items-center justify-between px-3 py-2.5 text-sm font-medium">Comparable prices ({comps.length})<Icon name="chevron" size={16} className="transition-transform group-open:rotate-180" /></summary>
                  <div className="max-h-72 overflow-auto border-t border-slate-200 px-3 dark:border-slate-800">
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
          </div>

          <div className="space-y-6 xl:sticky xl:top-24 xl:self-start">
            <Card title="Negotiate" icon="tag">
              {n.targetCad != null && (
                <ol className="mb-4 grid grid-cols-3 gap-2 text-center" aria-label="Negotiation prices">
                  {([['Open with', n.openingOfferCad, 'bg-slate-100 dark:bg-slate-800', 'Start here'], ['Aim for', n.targetCad, 'bg-brand-50 ring-1 ring-brand-300 dark:bg-brand-900/30 dark:ring-brand-700', 'Your target'], ['Walk away above', n.maximumCad, 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900', 'Hard limit']] as const).map(([label, value, cls, sub]) => (
                    <li key={label} className={`rounded-xl px-1.5 py-3 ${cls}`}><p className="text-[0.6875rem] font-semibold uppercase tracking-wide opacity-70">{label}</p><p className="num text-xl font-semibold">{money(value)}</p><p className="text-[0.6875rem] opacity-70">{sub}</p></li>
                  ))}
                </ol>
              )}
              <ul className="space-y-2">
                {n.messages.map((m, i) => (
                  <li key={m} className="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800">
                    <p className="mb-1 text-[0.6875rem] font-semibold uppercase tracking-wide text-slate-500">{['First message', 'If they counter', 'Final offer'][i] ?? `Message ${i + 1}`}</p>
                    <div className="flex items-start gap-3"><span className="flex-1">{m}</span><CopyButton text={m} /></div>
                  </li>
                ))}
              </ul>
              <ul className="mt-3 space-y-1 text-xs text-slate-500">{n.justification.map((j) => <li key={j}>{j}</li>)}</ul>
            </Card>
            <Card title="Risk indicators" icon="shield">
              {report.risks.length === 0 ? <p className="text-sm text-slate-600 dark:text-slate-400">No indicators detected. That does not mean the listing is safe: inspect before paying.</p> : (
                <ul className="space-y-3">
                  {report.risks.map((r) => (
                    <li key={r.code} className="flex gap-2.5"><Icon name="alert" size={17} className={`mt-0.5 ${r.severity === 'HIGH' ? 'text-bad' : r.severity === 'MEDIUM' ? 'text-warn' : 'text-slate-500'}`} /><div><p className="text-sm font-medium">{r.title} <Badge tone={severity[r.severity]}>{titleCase(r.severity)}</Badge></p><p className="text-sm text-slate-600 dark:text-slate-400">{r.explanation}</p></div></li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card title="Inspection assistant" icon="check" actions={<Link className="no-print inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-slate-100 dark:text-slate-900" to={`/reports/${report.id}/inspect`}>Start inspection<Icon name="arrow" size={13} /></Link>}>
          <div className="mb-3 flex items-center gap-3 text-sm"><span className="shrink-0"><strong className="num">{verified}</strong> of {report.checklist.length} verified</span><div className="flex-1"><Meter label="Checks verified" value={report.checklist.length ? Math.round((verified / report.checklist.length) * 100) : 0} /></div></div>
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {report.checklist.map((c) => {
              const state = report.condition.findings[c.key]?.state ?? 'UNKNOWN'
              return (
                <li key={c.key}>
                  <details className="group">
                    <summary className="flex cursor-pointer items-center gap-2.5 py-2.5 text-sm">
                      <span className={`grid size-5 shrink-0 place-items-center rounded-full border ${state === 'OK' ? 'border-good bg-good text-white' : state === 'FAULT' ? 'border-bad bg-bad text-white' : 'border-slate-300 text-transparent dark:border-slate-600'}`}><Icon name={state === 'FAULT' ? 'x' : 'check'} size={12} /></span>
                      <span className="flex-1">{c.label}{c.critical && <span className="ml-2 text-xs font-medium text-brand-700 dark:text-brand-300">critical</span>}</span>
                      <Badge tone={state === 'OK' ? 'good' : state === 'FAULT' ? 'bad' : 'neutral'}>{state === 'OK' ? 'Passes' : state === 'FAULT' ? 'Fails' : 'Unverified'}</Badge>
                      <Icon name="chevron" size={15} className="text-slate-400 transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="mb-3 ml-7 space-y-1 text-sm text-slate-600 dark:text-slate-400"><p><span className="font-medium text-slate-800 dark:text-slate-200">How to check:</span> {c.howToCheck}</p><p><span className="font-medium text-slate-800 dark:text-slate-200">Ask the seller:</span> {c.question}</p></div>
                  </details>
                </li>
              )
            })}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2"><CopyButton text={checklistText} label="Copy checklist for the meetup" /></div>
        </Card>

        <Card title="Faster for similar money" icon="trend">
          {report.alternatives.length === 0 ? <p className="text-sm text-slate-600 dark:text-slate-400">No comparably priced, faster product has enough price data.</p> : (
            <ul className="space-y-3">
              {report.alternatives.map((a) => {
                const perDollar = report.askingCad ? Math.round(((a.relativePerformance / a.priceCad) / (1 / report.askingCad) - 1) * 100) : null
                return (
                  <li key={a.productId}>
                    <Link to={`/compare?ids=${product.id},${a.productId}`} className="lift surface flex items-center gap-3 p-3">
                      <ProductTile category={product.category} className="size-14 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{a.name}</span>
                        <span className="mt-1 block h-1.5 overflow-hidden rounded bg-slate-200 dark:bg-slate-800" aria-hidden="true"><span className="block h-full bg-brand-600" style={{ width: `${Math.min(100, Math.round(a.relativePerformance * 100) / 1.5)}%` }} /></span>
                        <span className="mt-1 block text-xs text-slate-500">{Math.round(a.relativePerformance * 100)}% of this one’s speed{perDollar != null && ` · ${perDollar >= 0 ? '+' : ''}${perDollar}% performance per dollar`}</span>
                      </span>
                      <span className="text-right"><span className="num block text-base font-semibold">{money(a.priceCad)}</span><span className="text-xs text-slate-500">vs {money(report.askingCad)}</span></span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
          <p className="mt-3 text-xs text-slate-500">Speed is a theoretical specification index, not a benchmark. <Link to="/ownership" className="underline">Compare used with new</Link>.</p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <details className="group surface p-4">
          <summary className="flex cursor-pointer items-center justify-between text-sm font-semibold">How the deal score is built<Icon name="chevron" size={16} className="transition-transform group-open:rotate-180" /></summary>
          <ul className="mt-3 space-y-3">
            {deal.components.map((c) => (
              <li key={c.key}>
                <div className="mb-1 flex justify-between text-sm"><span>{c.label} <span className="text-xs text-slate-500">weight {c.weight}</span></span><span className="num font-semibold">{c.points ?? 'not scored'}</span></div>
                {c.points != null && <Meter label={c.label} value={c.points} />}
                <p className="mt-0.5 text-xs text-slate-500">{c.explanation}</p>
              </li>
            ))}
          </ul>
        </details>
        <details className="group surface p-4">
          <summary className="flex cursor-pointer items-center justify-between text-sm font-semibold">Specifications and sources<Icon name="chevron" size={16} className="transition-transform group-open:rotate-180" /></summary>
          <dl className="mt-3 text-sm">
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
      </div>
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
