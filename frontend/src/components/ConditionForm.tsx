import type { Check, CheckState, Condition, Grade } from '../lib/types'
import { titleCase } from '../lib/format'
import { Field } from './ui'

export const emptyCondition = (): Condition => ({ grade: 'UNKNOWN', findings: {}, warrantyMonths: null, accessories: [], batteryHealthPct: null })

const GRADES: Grade[] = ['UNKNOWN', 'NEW_SEALED', 'LIKE_NEW', 'GOOD', 'FAIR', 'POOR', 'FOR_PARTS']
const numberOrNull = (value: string) => (value === '' ? null : Math.max(0, Number(value)))

export function ConditionForm({ condition, checks, onChange, provenance, showHelp = false }: {
  condition: Condition
  checks: Check[]
  onChange: (next: Condition) => void
  provenance: 'SELLER_REPORTED' | 'USER_VERIFIED'
  showHelp?: boolean
}) {
  const setFinding = (key: string, state: CheckState) => {
    const findings = { ...condition.findings }
    if (state === 'UNKNOWN') delete findings[key]
    else findings[key] = { state, provenance, repairCostCad: null }
    onChange({ ...condition, findings })
  }
  const hasBattery = checks.some((c) => c.key === 'battery')
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Overall condition">
          {(id) => (
            <select id={id} className="input" value={condition.grade}
              onChange={(e) => onChange({ ...condition, grade: e.target.value as Grade, gradeProvenance: provenance })}>
              {GRADES.map((g) => <option key={g} value={g}>{g === 'UNKNOWN' ? 'Not sure' : titleCase(g)}</option>)}
            </select>
          )}
        </Field>
        <Field label="Warranty months left" hint="Leave empty if unknown">
          {(id) => <input id={id} className="input" type="number" min="0" max="120" value={condition.warrantyMonths ?? ''}
            onChange={(e) => onChange({ ...condition, warrantyMonths: numberOrNull(e.target.value) })} />}
        </Field>
        {hasBattery && (
          <Field label="Battery health %">
            {(id) => <input id={id} className="input" type="number" min="0" max="100" value={condition.batteryHealthPct ?? ''}
              onChange={(e) => onChange({ ...condition, batteryHealthPct: e.target.value === '' ? null : Math.min(100, Number(e.target.value)) })} />}
          </Field>
        )}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={condition.accessories.includes('original box')}
          onChange={(e) => onChange({ ...condition, accessories: e.target.checked ? ['original box'] : [] })} />
        Original box included
      </label>
      <ul className="divide-y divide-slate-200 dark:divide-slate-800">
        {checks.map((check) => {
          const state = condition.findings[check.key]?.state ?? 'UNKNOWN'
          return (
            <li key={check.key} className="py-3">
              <fieldset className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <legend className="sr-only">{check.label}</legend>
                <div aria-hidden="true">
                  <p className="text-sm font-medium">{check.label}{check.critical && <span className="ml-2 text-xs text-amber-700 dark:text-amber-400">critical</span>}</p>
                  {showHelp && <p className="text-xs text-slate-500 dark:text-slate-400">{check.howToCheck}</p>}
                </div>
                <div className="flex shrink-0 gap-1">
                  {(['OK', 'FAULT', 'UNKNOWN'] as CheckState[]).map((s) => (
                    <label key={s} className={`cursor-pointer rounded-lg border px-3 py-2 text-xs font-medium has-focus-visible:outline-2 has-focus-visible:outline-brand-600 ${
                      state === s ? (s === 'FAULT' ? 'border-red-700 bg-red-700 text-white' : s === 'OK' ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-500 bg-slate-500 text-white') : 'border-slate-300 dark:border-slate-700'}`}>
                      <input type="radio" className="sr-only" name={check.key} checked={state === s} onChange={() => setFinding(check.key, s)} />
                      {s === 'OK' ? 'Passes' : s === 'FAULT' ? 'Fails' : 'Unknown'}
                    </label>
                  ))}
                </div>
              </fieldset>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
