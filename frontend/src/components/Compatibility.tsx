import { Badge, type Tone } from './ui'

export interface Fit {
  state: 'COMPATIBLE' | 'INCOMPATIBLE' | 'UNKNOWN'
  findings: { rule: string; state: string; explanation: string }[]
  recommendedPsuWatts: number | null
}
const tone = (s: string): Tone => (s === 'COMPATIBLE' ? 'good' : s === 'INCOMPATIBLE' ? 'bad' : 'warn')
const label = (s: string) => (s === 'COMPATIBLE' ? 'Compatible' : s === 'INCOMPATIBLE' ? 'Incompatible' : 'Unverified')

export function FitSummary({ fit }: { fit: Fit }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer"><Badge tone={tone(fit.state)}>{label(fit.state)}</Badge> <span className="text-xs">details</span></summary>
      <ul className="mt-1 space-y-1">
        {fit.findings.map((f) => <li key={f.rule}><Badge tone={tone(f.state)}>{label(f.state)}</Badge> {f.explanation}</li>)}
        {fit.findings.length === 0 && <li>Nothing could be checked. Add your system parts.</li>}
        {fit.recommendedPsuWatts && <li>Recommended power supply: {fit.recommendedPsuWatts} W or more.</li>}
      </ul>
    </details>
  )
}
