import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ConditionForm } from '../components/ConditionForm'
import { Card, ErrorNotice, Notice, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { money } from '../lib/format'
import type { Condition, Report } from '../lib/types'

export function Inspect() {
  const { id } = useParams()
  const client = useQueryClient()
  const report = useQuery({ queryKey: ['report', id], queryFn: () => api<Report>(`/reports/${id}`) })
  const [edited, setEdited] = useState<Condition | null>(null)
  const reassess = useMutation({
    mutationFn: (condition: Condition) => api<Report>(`/reports/${id}/reassess`, { method: 'POST', json: { condition } }),
    onSuccess: (next) => client.setQueryData(['report', id], next),
  })
  if (!report.data) return report.error ? <ErrorNotice error={report.error} /> : <p role="status">Loading…</p>
  const r = report.data
  const condition = edited ?? r.condition
  const verified = r.checklist.filter((c) => condition.findings[c.key]?.provenance === 'USER_VERIFIED').length
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Inspection" lead={`${r.product.brand} ${r.product.model}. ${verified} of ${r.checklist.length} checks verified by you.`} />
      <div className="sticky top-0 z-10 mb-4">
        <Card>
          <dl className="grid grid-cols-3 text-center" aria-live="polite">
            <div><dt className="text-xs">Fair value</dt><dd className="text-xl font-bold">{money(r.valuation.fairValueCad)}</dd></div>
            <div><dt className="text-xs">Pay at most</dt><dd className="text-xl font-bold">{money(r.valuation.maxRecommendedCad)}</dd></div>
            <div><dt className="text-xs">Score</dt><dd className="text-xl font-bold">{r.deal.score ?? '—'}</dd></div>
          </dl>
          {reassess.isPending && <p role="status" className="mt-1 text-center text-xs">Updating…</p>}
        </Card>
      </div>
      <ErrorNotice error={reassess.error} />
      {r.listing.dataset === 'DEMO' && <Notice tone="warn">Demo prices.</Notice>}
      <Card>
        <ConditionForm condition={condition} checks={r.checklist} provenance="USER_VERIFIED" showHelp
          onChange={(next) => {
            setEdited(next)
            reassess.mutate(next)
          }} />
      </Card>
      <Link className="mt-4 inline-block underline" to={`/reports/${id}`}>Back to the report</Link>
    </div>
  )
}
