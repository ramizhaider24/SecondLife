import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ErrorNotice, Loading } from '../components/ui'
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
  const lat = s?.recentLatencyMs ?? []
  const Panel = ({ title, children, wide = false }: { title: string; children: ReactNode; wide?: boolean }) => (
    <section className={`border border-slate-700 bg-slate-900/60 ${wide ? 'md:col-span-2' : ''}`}>
      <h2 className="border-b border-slate-700 px-3 py-1.5 text-[0.6875rem] font-medium uppercase tracking-widest text-slate-400">{title}</h2>
      <div className="p-3">{children}</div>
    </section>
  )
  const dot = (ok: boolean) => <span aria-hidden="true" className={`mr-2 inline-block size-2 rounded-full ${ok ? 'bg-emerald-400' : 'bg-red-400'}`} />
  return (
    <div className="ops dark -mx-4 rounded-md bg-slate-950 px-4 py-5 text-slate-200 sm:mx-0 sm:px-6">
      <header className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-700 pb-3">
        <h1 className="text-base font-semibold text-white">system status</h1>
        <p className="text-xs text-slate-400">engineering view · refreshes every 3 s · Prometheus, Grafana and Jaeger: observability profile</p>
      </header>
      <ErrorNotice error={summary.error} />
      {!s && !summary.error && <Loading label="Loading status" />}
      {s && (
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title="Service health">
            <ul className="space-y-1">{Object.entries(s.services).map(([name, up]) => <li key={name} className="flex justify-between"><span>{dot(up)}{name}</span><span className={up ? 'text-emerald-300' : 'text-red-300'}>{up ? 'up' : 'down'}</span></li>)}
              <li className="flex justify-between"><span>{dot(!!s.worker)}worker</span><span className={s.worker ? 'text-emerald-300' : 'text-red-300'}>{s.worker ? 'reporting' : 'no heartbeat'}</span></li>
            </ul>
            {s.worker && <p className="mt-2 truncate text-xs text-slate-400">{s.worker}</p>}
          </Panel>
          <Panel title="Queues">
            <table className="w-full"><thead className="text-left text-xs text-slate-400"><tr><th scope="col" className="font-normal">queue</th><th scope="col" className="text-right font-normal">waiting</th><th scope="col" className="text-right font-normal">in flight</th><th scope="col" className="text-right font-normal">dead-lettered</th></tr></thead>
              <tbody>{Object.entries(s.queues).map(([name, q]) => <tr key={name}><th scope="row" className="text-left font-normal">{name}</th><td className="text-right tabular-nums">{q.visible ?? '?'}</td><td className="text-right tabular-nums">{q.inFlight ?? '?'}</td><td className={`text-right tabular-nums ${q.deadLettered ? 'text-red-300' : ''}`}>{q.deadLettered ?? '?'}</td></tr>)}</tbody></table>
          </Panel>
          <Panel title="Jobs (up to 100 per state)">
            <dl className="grid grid-cols-4 gap-2">{Object.entries(s.jobs).map(([state, n]) => <div key={state}><dt className="text-xs text-slate-400">{state.toLowerCase()}</dt><dd className="text-xl tabular-nums">{n}</dd></div>)}</dl>
          </Panel>
          <Panel title="Processing">
            <dl className="grid grid-cols-3 gap-2">
              <div><dt className="text-xs text-slate-400">last minute</dt><dd className="text-xl tabular-nums">{s.completedLastMinute}</dd></div>
              <div><dt className="text-xs text-slate-400">p50</dt><dd className="text-xl tabular-nums">{percentile(lat, 0.5) ?? '—'}<span className="text-xs text-slate-400"> ms</span></dd></div>
              <div><dt className="text-xs text-slate-400">p95</dt><dd className="text-xl tabular-nums">{percentile(lat, 0.95) ?? '—'}<span className="text-xs text-slate-400"> ms</span></dd></div>
            </dl>
            <p className="mt-2 text-xs text-slate-400">End-to-end latency of the last {lat.length} finished jobs.</p>
          </Panel>
          <Panel title="Recent failures" wide>
            {s.recentFailures.length === 0 ? <p className="text-slate-400">none recorded</p> : <ul className="space-y-1">{s.recentFailures.map((f) => <li key={f.id}><span className="text-red-300">{f.type}</span> {f.error} <span className="text-xs text-slate-400">after {f.attempts} attempt(s), {new Date(f.updatedAt).toLocaleString()}</span></li>)}</ul>}
          </Panel>
        </div>
      )}
    </div>
  )
}
