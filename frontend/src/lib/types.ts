export type Dataset = 'REAL' | 'DEMO'
export type Grade = 'NEW_SEALED' | 'LIKE_NEW' | 'GOOD' | 'FAIR' | 'POOR' | 'FOR_PARTS' | 'UNKNOWN'
export type CheckState = 'OK' | 'FAULT' | 'UNKNOWN'
export type Workload = 'GAMING' | 'PRODUCTIVITY' | 'COMPUTE' | 'MACHINE_LEARNING'

export interface Finding { state: CheckState; provenance: string; repairCostCad: number | null }
export interface Condition {
  grade: Grade
  gradeProvenance?: string
  findings: Record<string, Finding>
  warrantyMonths: number | null
  accessories: string[]
  batteryHealthPct: number | null
}
export interface Check {
  key: string; label: string; critical: boolean; faultFactor: number | null
  repairCostCad: number | null; howToCheck: string; question: string
}
export interface ProductSummary { id: string; category: string; name: string; brand: string; launchMsrpUsd: number | null }
export interface Product {
  id: string; category: string; brand: string; model: string
  specs: Record<string, number | string>; launchDate: string | null; launchMsrpUsd: number | null
  source: { name: string; url: string; license: string; retrieved: string }
}
export interface Match { productId: string; name: string; confidence: number; reasons: string[] }
export interface Parsed {
  price: number | null; currency: string; grade: Grade; warrantyMonths: number | null
  accessories: string[]; findings: Record<string, Finding>; signals: string[]; batteryHealthPct: number | null
}
export interface Valuation {
  status: 'OK' | 'INSUFFICIENT_DATA'
  fairValueCad: number | null; lowCad: number | null; highCad: number | null
  maxRecommendedCad: number | null; differenceCad: number | null; marketBaselineCad?: number | null
  confidence: number; confidenceLevel: 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH'
  comparableCount: number
  evidence?: { sold: number; asking: number; auction: number; oldest: string; newest: string; historical: boolean } | null; method: string
  adjustments: { code: string; label: string; amountCad: number; explanation: string }[]
  notes: string[]
}
export interface DealScore {
  score: number | null; verdict: string; provisional: boolean; version: string; caps: string[]
  components: { key: string; label: string; weight: number; points: number | null; explanation: string }[]
}
export interface Risk { code: string; severity: 'LOW' | 'MEDIUM' | 'HIGH'; title: string; explanation: string }
export interface Report {
  id: string; version: number; createdAt: string
  listing: { title: string | null; url: string | null; dataset: Dataset; productId: string; askingPrice: number | null }
  product: Product; matchConfidence: number; condition: Condition; askingCad: number | null
  valuation: Valuation; deal: DealScore; risks: Risk[]
  negotiation: {
    openingOfferCad: number | null; targetCad: number | null; maximumCad: number | null
    justification: string[]; messages: string[]; questions: string[]
  }
  checklist: Check[]
  alternatives: { productId: string; name: string; relativePerformance: number; priceCad: number; priceBasis: string }[]
  provenance: Record<string, unknown>
}
export interface Job { id: string; status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED'; error: string | null; attempts: number }
