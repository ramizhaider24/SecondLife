import { useQuery } from '@tanstack/react-query'
import { Badge, Card, ErrorNotice, PageHeader } from '../components/ui'
import { api } from '../lib/api'

interface Summary {
  services: Record<string, boolean>
  queues: Record<string, { visible?: number; inFlight?: number; deadLettered?: number; error?: string }>
  jobs: Record<string, number>
  recentFailures: { id: string; type: string; error: string; updatedAt: string; attempts: number }[]
  recentLatencyMs: number[]
  completedLastMinute: number
  worker: string | null
}

export const percentile = (sorted: number[], q: number) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : null)

export default function Operations() {
  const summary = useQuery({ queryKey: ['ops'], queryFn: () => api<Summary>('/ops/summary'), refetchInterval: 3000 })
  const s = summary.data
  return (
    <>
      <PageHeader title="Monitoring" lead="Live state of the local services. Prometheus, Grafana and Jaeger run with the observability profile." />
      <ErrorNotice error={summary.error} />
      {s && (
        <div className="grid gap-5 md:grid-cols-2">
          <Card title="Service health">
            <ul className="space-y-1 text-sm">{Object.entries(s.services).map(([name, up]) => <li key={name} className="flex justify-between"><span>{name}</span><Badge tone={up ? 'good' : 'bad'}>{up ? 'Up' : 'Down'}</Badge></li>)}
              <li className="flex justify-between"><span>worker</span><Badge tone={s.worker ? 'good' : 'bad'}>{s.worker ? 'Reporting' : 'No heartbeat'}</Badge></li>
            </ul>
            {s.worker && <p className="mt-2 text-xs text-slate-500">{s.worker}</p>}
          </Card>
          <Card title="Queues">
            <table className="w-full text-sm"><thead><tr className="text-left"><th scope="col">Queue</th><th scope="col">Waiting</th><th scope="col">In flight</th><th scope="col">Dead-lettered</th></tr></thead>
              <tbody>{Object.entries(s.queues).map(([name, q]) => <tr key={name}><th scope="row" className="text-left font-normal">{name}</th><td>{q.visible ?? '?'}</td><td>{q.inFlight ?? '?'}</td><td>{q.deadLettered ?? '?'}</td></tr>)}</tbody></table>
          </Card>
          <Card title="Jobs (up to 100 per state)">
            <dl className="grid grid-cols-4 text-center">{Object.entries(s.jobs).map(([state, n]) => <div key={state}><dt className="text-xs">{state}</dt><dd className="text-2xl font-bold">{n}</dd></div>)}</dl>
          </Card>
          <Card title="Processing">
            <p className="text-sm">Completed in the last minute: <strong>{s.completedLastMinute}</strong></p>
            <p className="text-sm">End-to-end latency of recent jobs: p50 {percentile(s.recentLatencyMs, 0.5) ?? '—'} ms, p95 {percentile(s.recentLatencyMs, 0.95) ?? '—'} ms</p>
          </Card>
          <Card title="Recent failures" className="md:col-span-2">
            {s.recentFailures.length === 0 ? <p className="text-sm">None recorded.</p> : <ul className="space-y-1 text-sm">{s.recentFailures.map((f) => <li key={f.id}><Badge tone="bad">{f.type}</Badge> {f.error} <span className="text-xs text-slate-500">after {f.attempts} attempt(s), {new Date(f.updatedAt).toLocaleString()}</span></li>)}</ul>}
          </Card>
        </div>
      )}
    </>
  )
}
