import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Badge, Button, Card, ErrorNotice, Meter, Notice, ScoreRing, type Tone } from '../components/ui'
import { api } from '../lib/api'
import { money, titleCase } from '../lib/format'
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

export function ReportView({ report }: { report: Report }) {
  const { valuation: v, deal, negotiation: n, product } = report
  const name = `${product.brand} ${product.model}${product.specs.vramGb ? ` ${product.specs.vramGb} GB` : ''}`
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center gap-6">
        <ScoreRing score={deal.score} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap gap-2">
            {report.listing.dataset === 'DEMO' && <Badge tone="warn">Demo data: not real prices</Badge>}
            {deal.provisional && deal.score != null && <Badge tone="warn">Provisional</Badge>}
          </div>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{name}</h1>
          <p className="text-lg font-medium">{deal.verdict}</p>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Asking {money(report.askingCad)}
            {v.differenceCad != null && (v.differenceCad > 0 ? ` · ${money(v.differenceCad)} above fair value` : ` · ${money(-v.differenceCad)} below fair value`)}
          </p>
        </div>
      </header>
      {deal.caps.map((c) => <Notice key={c} tone="bad">{c}</Notice>)}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Valuation">
          {v.status === 'INSUFFICIENT_DATA' ? (
            <Notice tone="warn">
              <p className="font-semibold">Not enough market data to price this.</p>
              {v.notes.map((note) => <p key={note}>{note}</p>)}
              <Link className="mt-2 inline-block font-semibold underline" to={`/collect?product=${product.id}`}>Add prices you have found for this product</Link>
            </Notice>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-3">
                <div><dt className="text-xs text-slate-500">Estimated fair value</dt><dd className="text-3xl font-bold">{money(v.fairValueCad)}</dd><dd className="text-xs">Range {money(v.lowCad)} – {money(v.highCad)}</dd></div>
                <div><dt className="text-xs text-slate-500">Pay at most</dt><dd className="text-3xl font-bold">{money(v.maxRecommendedCad)}</dd></div>
              </dl>
              {v.evidence && (
                <p className="mt-3 text-sm" data-testid="evidence">
                  Based on {v.evidence.sold} sold and {v.evidence.asking} asking price{v.evidence.asking === 1 ? '' : 's'}
                  {v.evidence.auction > 0 && <> ({v.evidence.auction} government auction{v.evidence.auction === 1 ? '' : 's'})</>},
                  {' '}seen {v.evidence.oldest === v.evidence.newest ? v.evidence.oldest : `${v.evidence.oldest} to ${v.evidence.newest}`}.
                  {' '}<Link className="underline" to={`/collect?product=${product.id}`}>Add more prices</Link>
                </p>
              )}
              {v.evidence?.historical && <Notice tone="warn">This estimate rests on older sales only. Treat it as a rough guide and add current prices.</Notice>}
              <div className="mt-4">
                <p className="mb-1 text-sm">Confidence: <strong>{titleCase(v.confidenceLevel)}</strong> ({Math.round(v.confidence * 100)}%) from {v.comparableCount} comparables</p>
                <Meter label="Valuation confidence" value={Math.round(v.confidence * 100)} />
              </div>
              {v.adjustments.length > 0 && (
                <table className="mt-4 w-full text-sm">
                  <caption className="mb-1 text-left font-semibold">Adjustments</caption>
                  <tbody>
                    {v.adjustments.map((a) => (
                      <tr key={a.code} className="border-t border-slate-200 dark:border-slate-800">
                        <th scope="row" className="py-1.5 text-left font-normal">{a.label}<span className="block text-xs text-slate-500">{a.explanation}</span></th>
                        <td className="py-1.5 text-right tabular-nums">{a.amountCad > 0 ? '+' : '−'}{money(Math.abs(a.amountCad))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <ul className="mt-3 list-disc pl-5 text-xs text-slate-500">{v.notes.map((note) => <li key={note}>{note}</li>)}</ul>
            </>
          )}
        </Card>

        <Card title="Score breakdown">
          <ul className="space-y-3">
            {deal.components.map((c) => (
              <li key={c.key}>
                <div className="mb-1 flex justify-between text-sm"><span>{c.label} <span className="text-xs text-slate-500">weight {c.weight}</span></span><span className="font-semibold">{c.points ?? 'not scored'}</span></div>
                {c.points != null && <Meter label={c.label} value={c.points} />}
                <p className="mt-0.5 text-xs text-slate-500">{c.explanation}</p>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Risk indicators">
          {report.risks.length === 0 ? <p className="text-sm">No indicators detected. That does not mean the listing is safe: inspect before paying.</p> : (
            <ul className="space-y-3">
              {report.risks.map((r) => (
                <li key={r.code}><Badge tone={severity[r.severity]}>{titleCase(r.severity)}</Badge> <strong className="text-sm">{r.title}</strong><p className="text-sm text-slate-600 dark:text-slate-400">{r.explanation}</p></li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Better alternatives">
          {report.alternatives.length === 0 ? <p className="text-sm">No comparably priced, faster product has enough price data.</p> : (
            <ul className="space-y-2 text-sm">
              {report.alternatives.map((a) => (
                <li key={a.productId} className="flex justify-between gap-2">
                  <Link className="underline" to={`/compare?ids=${product.id},${a.productId}`}>{a.name}</Link>
                  <span className="text-right">{money(a.priceCad)} · {Math.round(a.relativePerformance * 100)}% of this performance</span>
                </li>
              ))}
              <li className="text-xs text-slate-500">Performance is a theoretical specification index.</li>
            </ul>
          )}
        </Card>

        <Card title="Negotiate">
          {n.targetCad != null && (
            <dl className="mb-4 grid grid-cols-3 gap-2 text-center">
              {([['Open with', n.openingOfferCad], ['Aim for', n.targetCad], ['Walk above', n.maximumCad]] as const).map(([label, value]) => (
                <div key={label} className="rounded-lg bg-slate-100 p-2 dark:bg-slate-800"><dt className="text-xs">{label}</dt><dd className="text-lg font-bold">{money(value)}</dd></div>
              ))}
            </dl>
          )}
          <ul className="space-y-2">
            {n.messages.map((m) => (
              <li key={m} className="flex items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-800"><span className="flex-1">{m}</span><CopyButton text={m} /></li>
            ))}
          </ul>
          <ul className="mt-3 list-disc pl-5 text-xs text-slate-500">{n.justification.map((j) => <li key={j}>{j}</li>)}</ul>
        </Card>

        <Card title="Inspect before you pay" actions={<Link className="no-print rounded-lg bg-brand-700 px-3 py-1.5 text-sm font-medium text-white" to={`/reports/${report.id}/inspect`}>Start inspection</Link>}>
          <ul className="space-y-1.5 text-sm">
            {report.checklist.map((c) => {
              const state = report.condition.findings[c.key]?.state ?? 'UNKNOWN'
              return <li key={c.key} className="flex justify-between gap-2"><span>{c.label}</span><Badge tone={state === 'OK' ? 'good' : state === 'FAULT' ? 'bad' : 'neutral'}>{state === 'OK' ? 'Passes' : state === 'FAULT' ? 'Fails' : 'Unverified'}</Badge></li>
            })}
          </ul>
          {n.questions.length > 0 && (
            <details className="mt-3 text-sm"><summary className="cursor-pointer font-medium">Questions for the seller</summary><ul className="mt-2 list-disc pl-5">{n.questions.map((q) => <li key={q}>{q}</li>)}</ul></details>
          )}
        </Card>
      </div>

      <Card title="Product and sources">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
          {Object.entries(product.specs).filter(([, value]) => typeof value !== 'object').map(([key, value]) => (
            <div key={key} className="flex justify-between gap-2"><dt className="text-slate-500">{key}</dt><dd>{String(value)}</dd></div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-slate-500">
          Specifications: <a className="underline" href={product.source.url} rel="noreferrer" target="_blank">{product.source.name}</a> ({product.source.license}), retrieved {product.source.retrieved}.
          Comparables: {(report.provenance.comparables as string[] | undefined)?.join(', ') || 'none'}. Method {v.method}; score {deal.version}.
          Report version {report.version}, {new Date(report.createdAt).toLocaleString()}.
        </p>
      </Card>
    </div>
  )
}

export function ReportPage() {
  const { id } = useParams()
  const report = useQuery({ queryKey: ['report', id], queryFn: () => api<Report>(`/reports/${id}`) })
  const watch = useMutation({
    mutationFn: (r: Report) => api('/watchlist', { method: 'POST', json: { productId: r.product.id, reportId: r.id, targetPriceCad: r.negotiation.targetCad, dataset: r.listing.dataset } }),
  })
  if (report.isLoading) return <p role="status">Loading report…</p>
  if (!report.data) return <ErrorNotice error={report.error} />
  return (
    <>
      <div className="no-print mb-5 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => window.print()}>Print or save as PDF</Button>
        <a className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium dark:border-slate-700" href={`/api/v1/reports/${id}/export`}>Download JSON</a>
        <Button variant="secondary" disabled={watch.isPending || watch.isSuccess} onClick={() => watch.mutate(report.data)}>{watch.isSuccess ? 'Watching' : 'Watch this listing'}</Button>
      </div>
      <ErrorNotice error={watch.error} />
      <ReportView report={report.data} />
    </>
  )
}
