import { Link } from 'react-router-dom'
import { Card, ErrorNotice, Notice, PageHeader } from '../components/ui'
import { money } from '../lib/format'
import { useHoldings } from './Portfolio'
import { CopyButton } from './Report'

export default function Selling() {
  const holdings = useHoldings()
  return (
    <>
      <PageHeader title="Selling advisor" lead="Suggested price and a listing you can copy, based on items in your portfolio." />
      <ErrorNotice error={holdings.error} />
      {holdings.data?.length === 0 && <Notice>Add items to your <Link className="underline" to="/portfolio">portfolio</Link> first.</Notice>}
      <div className="space-y-5">
        {holdings.data?.map((h) => (
          <Card key={h.asset.id} title={h.selling.title} actions={<CopyButton text={h.selling.description} />}>
            <p className="mb-2 text-sm">{h.selling.listPriceCad == null ? 'No price suggestion without enough comparable data.' : <>List at <strong>{money(h.selling.listPriceCad)}</strong>; consider offers above {money(h.selling.minimumCad)}.</>} {h.asset.dataset === 'DEMO' && '(Demo prices.)'}</p>
            <pre className="whitespace-pre-wrap rounded-lg bg-slate-100 p-3 text-sm dark:bg-slate-800">{h.selling.description}</pre>
            <ul className="mt-2 list-disc pl-5 text-xs text-slate-500">{h.selling.tips.map((t) => <li key={t}>{t}</li>)}</ul>
          </Card>
        ))}
      </div>
    </>
  )
}
