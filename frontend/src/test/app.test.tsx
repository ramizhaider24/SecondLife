import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { App } from '../App'
import { ConditionForm, emptyCondition } from '../components/ConditionForm'
import { api, waitForJob } from '../lib/api'
import { decodeImport, money } from '../lib/format'
import { SettingsProvider } from '../lib/settings'
import { percentile } from '../pages/Operations'
import { ReportView } from '../pages/Report'
import type { Report } from '../lib/types'

const respond = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }))
const stub = (routes: Record<string, unknown>) => {
  const fetchMock = vi.fn((url: string, _init?: RequestInit) => {
    const key = Object.keys(routes).find((k) => url.startsWith(`/api/v1${k}`))
    return key ? respond(routes[key]) : respond({ detail: 'not found' }, 404)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SettingsProvider>
        <MemoryRouter initialEntries={[path]}><App /></MemoryRouter>
      </SettingsProvider>
    </QueryClientProvider>,
  )

const report: Report = {
  id: 'r1', version: 1, createdAt: '2026-06-01T00:00:00Z',
  listing: { title: 't', url: null, dataset: 'DEMO', productId: 'p', askingPrice: 400 },
  product: { id: 'p', category: 'GPU', brand: 'NVIDIA', model: 'GeForce RTX 3080', specs: { vramGb: 10 }, launchDate: null, launchMsrpUsd: 699, source: { name: 'Wikipedia', url: 'https://example.org', license: 'CC BY-SA 4.0', retrieved: '2026-06-01' } },
  matchConfidence: 1, condition: emptyCondition(), askingCad: 400,
  valuation: { status: 'INSUFFICIENT_DATA', fairValueCad: null, lowCad: null, highCad: null, maxRecommendedCad: null, differenceCad: null, confidence: 0, confidenceLevel: 'NONE', comparableCount: 1, method: 'm', adjustments: [], notes: ['Need at least 3'] },
  deal: { score: null, verdict: 'Not enough evidence to score this deal', provisional: true, version: 'v1', caps: [], components: [] },
  risks: [], negotiation: { openingOfferCad: null, targetCad: null, maximumCad: null, justification: [], messages: [], questions: [] },
  checklist: [], alternatives: [], provenance: {},
}

describe('report', () => {
  it('never shows a price or score when data is insufficient', () => {
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><ReportView report={report} /></MemoryRouter></QueryClientProvider>)
    expect(screen.getByText('Not enough market data to price this.')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Deal score unavailable' })).toBeInTheDocument()
    expect(screen.getByText('Demo data: not real prices')).toBeInTheDocument()
    expect(screen.queryByText('Estimated fair value')).not.toBeInTheDocument()
  })
})

describe('condition form', () => {
  const check = { key: 'fans', label: 'Fans spin quietly', critical: false, faultFactor: null, repairCostCad: 45, howToCheck: 'listen', question: 'q' }
  it('records a finding with its provenance and can clear it', async () => {
    const onChange = vi.fn()
    const { rerender } = render(<ConditionForm condition={emptyCondition()} checks={[check]} onChange={onChange} provenance="USER_VERIFIED" />)
    await userEvent.click(screen.getByRole('radio', { name: 'Fails' }))
    expect(onChange.mock.calls[0][0].findings.fans).toEqual({ state: 'FAULT', provenance: 'USER_VERIFIED', repairCostCad: null })
    rerender(<ConditionForm condition={onChange.mock.calls[0][0]} checks={[check]} onChange={onChange} provenance="USER_VERIFIED" />)
    await userEvent.click(screen.getByRole('radio', { name: 'Unknown' }))
    expect(onChange.mock.calls[1][0].findings).toEqual({})
  })
})

describe('analyze flow', () => {
  it('parses, matches, sends condition with an idempotency key and opens the report', async () => {
    const fetchMock = stub({
      '/listings/parse': { extracted: { price: 420, currency: 'CAD', grade: 'LIKE_NEW', warrantyMonths: 6, accessories: [], findings: {}, signals: [], batteryHealthPct: null }, matches: [{ productId: 'p', name: 'RTX 3080', confidence: 1, reasons: [] }] },
      '/products/p': report.product,
      '/products': { items: [{ id: 'p', category: 'GPU', name: 'RTX 3080', brand: 'NVIDIA' }] },
      '/categories': [{ category: 'GPU', checks: [] }],
      '/analyses': { jobId: 'j1', reportId: 'r1' },
      '/jobs/j1': { status: 'SUCCEEDED' },
      '/reports/r1': report,
    })
    const user = userEvent.setup()
    renderAt('/analyze')
    await user.type(screen.getByLabelText('Listing title'), 'RTX 3080 10GB')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByLabelText('Asking price')).toHaveValue(420)
    await user.click(screen.getByRole('button', { name: 'Confirm product' }))
    await user.click(await screen.findByRole('button', { name: /Get analysis/ }))
    expect(await screen.findByText('Not enough market data to price this.')).toBeInTheDocument()
    const call = fetchMock.mock.calls.find(([url]) => url === '/api/v1/analyses')!
    expect(JSON.parse(call[1]!.body as string)).toMatchObject({ productId: 'p', askingPrice: 420, condition: { grade: 'LIKE_NEW', warrantyMonths: 6 }, dataset: 'REAL' })
    expect((call[1]!.headers as Record<string, string>)['Idempotency-Key']).toBeTruthy()
  })
})

describe('demo mode', () => {
  it('is visibly labelled on every page', async () => {
    localStorage.setItem('dataset', 'DEMO')
    stub({ '/reports': { items: [] } })
    renderAt('/')
    expect(await screen.findByText(/prices are synthetic/i)).toBeInTheDocument()
  })
  it('toggles dark mode', async () => {
    stub({ '/reports': { items: [] } })
    renderAt('/')
    await userEvent.click(screen.getByRole('button', { name: 'Dark mode' }))
    await waitFor(() => expect(document.documentElement).toHaveClass('dark'))
  })
})

describe('helpers', () => {
  it('surfaces the server problem detail', async () => {
    vi.stubGlobal('fetch', () => respond({ detail: 'price out of range' }, 400))
    await expect(api('/x')).rejects.toThrow('price out of range')
  })
  it('reports a failed job', async () => {
    stub({ '/jobs/j': { status: 'FAILED', error: 'boom' } })
    await expect(waitForJob('j')).rejects.toThrow('boom')
  })
  it('decodes an extension import and ignores junk', () => {
    const encoded = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify({ title: 'RTX — 3080', price: '400', evil: {} })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    expect(decodeImport(`#import=${encoded}`)).toMatchObject({ title: 'RTX — 3080', price: '400' })
    expect(decodeImport('#import=%%%')).toBeNull()
    expect(decodeImport('#import=bm90anNvbg')).toBeNull()
  })
  it('formats money and percentiles', () => {
    expect(money(null)).toBe('—')
    expect(money(1234.4)).toContain('1,234')
    expect(percentile([1, 2, 3, 4], 0.5)).toBe(3)
    expect(percentile([], 0.5)).toBeNull()
  })
})
