import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react'

export function Card({ title, children, className = '', actions }: { title?: string; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 ${className}`}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-base font-semibold">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}

export function Button({ variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' }) {
  const styles = {
    primary: 'bg-brand-700 text-white hover:bg-brand-900',
    secondary: 'border border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800',
    danger: 'bg-red-700 text-white hover:bg-red-800',
  }[variant]
  return <button type="button" className={`rounded-lg px-4 py-2 text-sm font-medium transition disabled:opacity-50 ${styles} ${className}`} {...props} />
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>
      {children(id)}
      {hint && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  )
}

const tones = {
  neutral: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
  good: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  warn: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  bad: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200',
}
export type Tone = keyof typeof tones

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>
}

export function Notice({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <div role={tone === 'bad' ? 'alert' : 'status'} className={`rounded-xl px-4 py-3 text-sm ${tones[tone]}`}>{children}</div>
}

export function ErrorNotice({ error }: { error: unknown }) {
  return error ? <Notice tone="bad">{error instanceof Error ? error.message : String(error)}</Notice> : null
}

export function PageHeader({ title, lead }: { title: string; lead?: string }) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      {lead && <p className="mt-1 max-w-2xl text-slate-600 dark:text-slate-400">{lead}</p>}
    </header>
  )
}

export function ScoreRing({ score, size = 140 }: { score: number | null; size?: number }) {
  const radius = 52
  const circumference = 2 * Math.PI * radius
  const colour = score == null ? '#94a3b8' : score >= 75 ? '#059669' : score >= 60 ? '#65a30d' : score >= 45 ? '#d97706' : '#dc2626'
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={score == null ? 'Deal score unavailable' : `Deal score ${score} out of 100`}>
      <circle cx="60" cy="60" r={radius} fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="11" />
      {score != null && (
        <circle cx="60" cy="60" r={radius} fill="none" stroke={colour} strokeWidth="11" strokeLinecap="round"
          strokeDasharray={`${(score / 100) * circumference} ${circumference}`} transform="rotate(-90 60 60)" />
      )}
      <text x="60" y="68" textAnchor="middle" fontSize="32" fontWeight="700" fill="currentColor">{score ?? '?'}</text>
    </svg>
  )
}

export function Meter({ label, value }: { label: string; value: number }) {
  return (
    <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-2 rounded-full bg-brand-600" style={{ width: `${value}%` }} />
    </div>
  )
}
