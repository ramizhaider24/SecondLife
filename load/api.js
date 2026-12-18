// Steady mixed load against the local stack. MODE=read | analyse
import http from 'k6/http'
import { check, sleep } from 'k6'
import { Trend } from 'k6/metrics'

const BASE = __ENV.BASE_URL || 'http://api:8080'
const MODE = __ENV.MODE || 'read'
const endToEnd = new Trend('analysis_end_to_end_ms', true)

export const options = {
  vus: Number(__ENV.VUS || 10),
  duration: __ENV.DURATION || '60s',
  summaryTrendStats: ['avg', 'med', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    checks: ['rate>0.99'],
    // Thresholds are loose: they exist so the summary export carries a per-endpoint breakdown.
    'http_req_duration{name:/products}': ['max>=0'], 'http_req_duration{name:/products/{id}}': ['max>=0'], 'http_req_duration{name:/compare}': ['max>=0'], 'http_req_duration{name:/reports}': ['max>=0'],
  },
}

export function setup() {
  check(http.post(`${BASE}/api/v1/demo/seed`, null), { seeded: (r) => r.status === 200 })
}

const PRODUCT = 'gpu-nvidia-geforce-rtx-3080-10gb'

export default function () {
  if (MODE === 'read') {
    for (const path of ['/products?query=3080', `/products/${PRODUCT}`, `/compare?ids=${PRODUCT}&dataset=DEMO`, '/reports?limit=10']) {
      check(http.get(`${BASE}/api/v1${path}`, { tags: { name: path.startsWith('/products/') ? '/products/{id}' : path.split('?')[0] } }), { ok: (r) => r.status === 200 })
    }
    return
  }
  const started = Date.now()
  const body = JSON.stringify({ productId: PRODUCT, title: `load ${__VU}-${__ITER}`, askingPrice: 400, currency: 'CAD', dataset: 'DEMO' })
  const accepted = http.post(`${BASE}/api/v1/analyses`, body, { headers: { 'Content-Type': 'application/json' }, tags: { name: 'submit' } })
  if (!check(accepted, { accepted: (r) => r.status === 202 })) return
  const job = accepted.json('jobId')
  for (let i = 0; i < 600; i++) {
    const status = http.get(`${BASE}/api/v1/jobs/${job}`, { tags: { name: 'poll' } }).json('status')
    if (status === 'SUCCEEDED' || status === 'FAILED') {
      check(status, { succeeded: (s) => s === 'SUCCEEDED' })
      endToEnd.add(Date.now() - started)
      return
    }
    sleep(0.1)
  }
  check(null, { 'finished within 60s': () => false })
}
