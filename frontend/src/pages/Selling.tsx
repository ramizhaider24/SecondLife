import { Link } from 'react-router-dom'
import { Icon } from '../components/icons'
import { ProductTile } from '../components/Illustration'
import { Badge, Card, Empty, ErrorNotice, PageHeader, Stat } from '../components/ui'
import { money, titleCase } from '../lib/format'
import { AddItemForm, useHoldings } from './Portfolio'
import { CopyButton } from './Report'

const HOW = [['box', 'Add what you are selling', 'Pick the model, what you paid and its condition.'], ['scale', 'We price it from evidence', 'The same condition-adjusted valuation used in reports, from comparables you have added.'], ['copy', 'Copy a ready listing', 'A factual title and description, with the lowest offer worth considering.']] as const

export default function Selling() {
  const holdings = useHoldings()
  const list = holdings.data ?? []
  return (
    <>
      <PageHeader eyebrow="Selling advisor" title="Selling advisor" lead="Get a suggested asking price, the evidence behind it and a listing you can copy." />
      <ErrorNotice error={holdings.error} />
      {holdings.isSuccess && list.length === 0 && (
        <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
          <div className="space-y-4">
            <Empty icon="tag" title="Add something to sell">Nothing is made up here: the advisor only prices items you add, using prices you have collected.</Empty>
            <ol className="space-y-3">
              {HOW.map(([icon, title, text], i) => (
                <li key={title} className="surface flex gap-3 p-4"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100 dark:bg-brand-900/40 dark:text-brand-300 dark:ring-brand-900"><Icon name={icon} size={18} /></span><div><p className="text-sm font-semibold"><span className="num text-brand-600">{i + 1}.</span> {title}</p><p className="text-sm text-slate-600 dark:text-slate-400">{text}</p></div></li>
              ))}
            </ol>
          </div>
          <Card title="Add an electronic product" icon="plus"><AddItemForm /></Card>
        </div>
      )}
      <div className="space-y-6">
        {list.map((h) => {
          const fair = h.valuation.fairValueCad
          const adj = h.valuation.adjustments
          return (
            <section key={h.asset.id} className="surface overflow-hidden" aria-label={h.name}>
              <div className="flex flex-wrap items-center gap-4 border-b border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-800/30">
                <ProductTile category={h.asset.productId.split('-')[0].toUpperCase()} className="size-16 shrink-0" />
                <div className="min-w-0 flex-1"><h2 className="text-xl font-semibold tracking-tight">{h.name} {h.asset.dataset === 'DEMO' && <Badge tone="warn">Demo prices</Badge>}</h2><p className="text-sm text-slate-500">Bought for {money(h.asset.purchasePriceCad)} on {h.asset.purchaseDate}</p></div>
                {h.selling.listPriceCad != null && <dl className="grid grid-cols-3 gap-5"><Stat label="List at" value={money(h.selling.listPriceCad)} /><Stat label="Accept above" value={money(h.selling.minimumCad)} /><Stat label="Fair value" value={money(fair)} /></dl>}
              </div>
              <div className="grid gap-6 p-5 lg:grid-cols-2">
                <div className="space-y-4">
                  {h.selling.listPriceCad == null ? <p className="text-sm text-slate-600 dark:text-slate-400">No price suggestion: there are not enough comparable prices. <Link to="/collect" className="underline">Add prices you have found</Link>.</p> : (
                    <div>
                      <h3 className="mb-2 text-sm font-semibold">Pricing evidence</h3>
                      <table className="spec-table"><caption className="sr-only">How the price is built</caption><tbody>
                        {h.valuation.marketBaselineCad != null && <tr><th scope="row">Market baseline</th><td className="num text-right">{money(h.valuation.marketBaselineCad)}</td></tr>}
                        {adj.map((a) => <tr key={a.code}><th scope="row" title={a.explanation}>{a.label.replace(/^Overall condition: /, 'Condition: ')}</th><td className={`num text-right ${a.amountCad >= 0 ? 'text-good dark:text-[#7fd3a1]' : 'text-bad dark:text-[#f2a39d]'}`}>{a.amountCad >= 0 ? '+' : '−'}{money(Math.abs(a.amountCad))}</td></tr>)}
                        <tr className="font-semibold"><th scope="row">Fair value</th><td className="num text-right">{money(fair)}</td></tr>
                      </tbody></table>
                      <p className="mt-2 text-xs text-slate-500">{h.valuation.comparableCount} comparable prices · {titleCase(h.valuation.confidenceLevel)} confidence</p>
                    </div>
                  )}
                  <div><h3 className="mb-2 text-sm font-semibold">Selling recommendations</h3><ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">{h.selling.tips.map((t) => <li key={t} className="flex gap-2"><Icon name="check" size={15} className="mt-0.5 shrink-0 text-good" />{t}</li>)}</ul></div>
                </div>
                <div>
                  <div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold">Listing you can copy</h3><CopyButton text={`${h.selling.title}\n\n${h.selling.description}`} label="Copy listing" /></div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-950"><p className="font-semibold">{h.selling.title}</p><pre className="mt-2 whitespace-pre-wrap font-sans text-sm text-slate-700 dark:text-slate-300">{h.selling.description}</pre></div>
                </div>
              </div>
            </section>
          )
        })}
        {list.length > 0 && <Card title="Add another item" icon="plus"><AddItemForm /></Card>}
      </div>
    </>
  )
}
