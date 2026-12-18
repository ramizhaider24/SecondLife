import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Badge, Card } from '../components/ui'
import { api } from '../lib/api'
import { money } from '../lib/format'

interface Summary { id: string; product: string; score: number | null; verdict: string; askingCad: number | null; dataset: string }

export function Landing() {
  const reports = useQuery({ queryKey: ['reports'], queryFn: () => api<{ items: Summary[] }>('/reports?limit=6') })
  return (
    <div className="space-y-10">
      <section className="rounded-3xl bg-slate-900 px-6 py-12 text-white sm:px-12">
        <p className="text-sm font-semibold uppercase tracking-widest text-brand-300">SecondLife</p>
        <h1 className="mt-2 max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">Know what it&rsquo;s worth before you buy it.</h1>
        <p className="mt-4 max-w-xl text-slate-300">Paste a used-electronics listing and get a fair price, a deal score you can inspect, what to test before paying, and what to offer.</p>
        <ol className="mt-5 flex max-w-2xl flex-wrap gap-x-6 gap-y-1 text-sm text-slate-300">
          {['Paste the listing', 'Add prices you find', 'See the valuation', 'Inspect and negotiate'].map((step, i) => <li key={step}><span className="mr-1 font-bold text-brand-300">{i + 1}</span>{step}</li>)}
        </ol>
        <Link to="/analyze" className="mt-6 inline-block rounded-lg bg-brand-500 px-6 py-3 font-semibold text-slate-950 hover:bg-brand-300">Analyze a listing</Link>
      </section>
      <div className="grid gap-4 md:grid-cols-3">
        {[
          ['Evidence, not guesses', 'Prices come from sales and listings you can see: Canadian government auction results through 2025, plus any you add. Without enough of them you are told so, not given a made-up number.'],
          ['Every point explained', 'Each adjustment to value and each part of the score is listed, with confidence shown separately.'],
          ['Runs on your computer', 'No accounts and no cloud. Your listings stay on this machine and can be exported or deleted.'],
        ].map(([title, body]) => <Card key={title} title={title}><p className="text-sm text-slate-600 dark:text-slate-400">{body}</p></Card>)}
      </div>
      {!!reports.data?.items.length && (
        <Card title="Recent reports">
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {reports.data.items.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link to={`/reports/${r.id}`} className="font-medium underline-offset-2 hover:underline">{r.product}</Link>
                <span className="flex items-center gap-2 text-sm">
                  {r.dataset === 'DEMO' && <Badge tone="warn">Demo</Badge>}
                  {money(r.askingCad)} · {r.score == null ? 'no score' : `${r.score}/100`}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
