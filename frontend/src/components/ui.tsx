import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Illustration } from './Illustration'
import { Icon, type IconName } from './icons'

/** Brand mark: a loop that restarts at a dot ("second life"), on an ink tile like an app icon. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--color-slate-900)" className="dark:fill-slate-100" />
      <path d="M23.200 13A8 8 0 1 1 19 8.600" stroke="var(--color-brand-500)" strokeWidth="2.800" fill="none" strokeLinecap="round" />
      <circle cx="22.500" cy="9.500" r="2.300" fill="var(--color-brand-500)" />
    </svg>
  )
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <Mark />
      <span className="text-[1.15rem] leading-none tracking-[-0.035em]"><span className="font-medium">second</span><span className="font-extrabold text-brand-600 dark:text-brand-500">life</span></span>
    </span>
  )
}

/** A raised surface for one coherent block of content. `flat` drops the elevation for dense or nested content. */
export function Card({ title, children, className = '', actions, boxed = false, flat = false, icon }: { title?: string; children: ReactNode; className?: string; actions?: ReactNode; boxed?: boolean; flat?: boolean; icon?: IconName }) {
  return (
    <section className={`${flat || boxed ? 'rounded-xl border border-slate-200 dark:border-slate-800' : 'surface'} min-w-0 p-4 sm:p-5 ${className}`}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="flex items-center gap-2 text-[0.9375rem] font-semibold tracking-tight">{icon && <Icon name={icon} size={16} className="text-brand-600 dark:text-brand-500" />}{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}

export function Button({ variant = 'primary', className = '', icon, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'accent' | 'secondary' | 'danger' | 'ghost'; icon?: IconName }) {
  const styles = {
    primary: 'bg-slate-900 text-white shadow-sm hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white',
    accent: 'bg-brand-600 text-white shadow-[0_1px_0_rgb(255_255_255/0.18)_inset,0_1px_2px_rgb(92_38_16/0.4)] hover:bg-brand-700 dark:bg-brand-500 dark:text-slate-950 dark:hover:bg-brand-300',
    secondary: 'border border-slate-300 bg-white text-slate-900 shadow-sm hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-500 dark:hover:bg-slate-800',
    ghost: 'text-slate-700 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800',
    danger: 'bg-bad text-white shadow-sm hover:opacity-90',
  }[variant]
  return (
    <button type="button" className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-[background-color,transform,box-shadow] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none ${styles} ${className}`} {...props}>
      {icon && <Icon name={icon} size={16} />}{children}
    </button>
  )
}

export function Field({ label, hint, optional = false, error, children }: { label: string; hint?: string; optional?: boolean; error?: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between text-[0.8125rem] font-medium text-slate-700 dark:text-slate-300">
        <span>{label}</span>{optional && <span className="text-xs font-normal text-slate-500">Optional</span>}
      </label>
      {children(id)}
      {error ? <p role="alert" className="mt-1 flex items-center gap-1 text-xs text-bad dark:text-[#f2a39d]"><Icon name="alert" size={13} />{error}</p>
        : hint && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  )
}

const tones = {
  neutral: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
  good: 'border-good/40 bg-good/10 text-[#1f5a39] dark:border-good/50 dark:bg-good/15 dark:text-[#7fd3a1]',
  warn: 'border-warn/40 bg-warn/10 text-[#6f4a00] dark:border-warn/50 dark:bg-warn/15 dark:text-[#e8bd62]',
  bad: 'border-bad/40 bg-bad/10 text-[#8c1c16] dark:border-bad/50 dark:bg-bad/15 dark:text-[#f2a39d]',
}
export type Tone = keyof typeof tones

/** A small square label. Colour never carries meaning alone: the text always does. */
export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-block rounded-md border px-1.5 py-0.5 text-[0.6875rem] font-semibold uppercase leading-none tracking-wide ${tones[tone]}`}>{children}</span>
}

export function Notice({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <div role={tone === 'bad' ? 'alert' : 'status'} className={`flex gap-2.5 rounded-lg border px-3.5 py-3 text-sm ${tones[tone]}`}><Icon name={tone === 'good' ? 'check' : tone === 'neutral' ? 'info' : 'alert'} size={17} className="mt-px" /><div className="min-w-0 flex-1">{children}</div></div>
}

export function ErrorNotice({ error }: { error: unknown }) {
  return error ? <Notice tone="bad">{error instanceof Error ? error.message : String(error)}</Notice> : null
}

export function Empty({ title, children, icon = 'box', action, art }: { title: string; children?: ReactNode; icon?: IconName; action?: ReactNode; art?: ReactNode }) {
  return (
    <div className="surface animate-rise px-6 py-10 text-center">
      {art ?? <span className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100 dark:bg-brand-900/40 dark:text-brand-300 dark:ring-brand-900"><Icon name={icon} size={22} /></span>}
      <p className="text-lg font-semibold tracking-tight">{title}</p>
      {children && <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">{children}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="space-y-3" aria-label={label}>
      <div className="h-6 w-1/3 animate-pulse rounded-sm bg-slate-200 dark:bg-slate-800" />
      <div className="h-4 w-2/3 animate-pulse rounded-sm bg-slate-200 dark:bg-slate-800" />
      <div className="h-40 animate-pulse rounded-md bg-slate-200/70 dark:bg-slate-800/70" />
      <span className="sr-only">{label}…</span>
    </div>
  )
}

/** A figure with its label above. */
export function Stat({ label, value, note, big = false, className = '' }: { label: string; value: ReactNode; note?: ReactNode; big?: boolean; className?: string }) {
  return (
    <div className={className}>
      <dt className="eyebrow">{label}</dt>
      <dd className={`num ${big ? 'text-4xl font-semibold sm:text-5xl' : 'text-2xl font-semibold'}`}>{value}</dd>
      {note && <dd className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{note}</dd>}
    </div>
  )
}

export function PageHeader({ title, lead, actions, eyebrow }: { title: string; lead?: string; actions?: ReactNode; eyebrow?: string }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-brand-600 dark:text-brand-500">{eyebrow}</p>}
        <h1 className="text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">{title}</h1>
        {lead && <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-400">{lead}</p>}
      </div>
      {actions}
    </header>
  )
}

const BANDS = [
  { to: 45, label: 'Poor', colour: 'var(--color-bad)', text: 'text-[#a3221b] dark:text-[#f2a39d]' },
  { to: 60, label: 'Fair', colour: '#b0701a', text: 'text-[#8a5700] dark:text-[#e8bd62]' },
  { to: 75, label: 'Good', colour: '#6c8a2b', text: 'text-[#4a6a10] dark:text-[#b3d36b]' },
  { to: 101, label: 'Strong', colour: 'var(--color-good)', text: 'text-[#25683f] dark:text-[#7fd3a1]' },
]

/** The deal score: a half-dial with four named bands, a marker at the score and the band written out under the number. */
export function ScoreRing({ score, size = 140, label }: { score: number | null; size?: number; label?: string }) {
  const band = score == null ? null : BANDS.find((b) => score < b.to)!
  const cx = 100
  const cy = 100
  const r = 82
  const pt = (v: number, rad = r) => {
    const a = (Math.PI * (180 + v * 1.8)) / 180
    return [cx + rad * Math.cos(a), cy + rad * Math.sin(a)]
  }
  const arc = (from: number, to: number) => {
    const [x1, y1] = pt(from)
    const [x2, y2] = pt(to)
    return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`
  }
  const edges = [0, 45, 60, 75, 100]
  const [mx, my] = score == null ? [0, 0] : pt(score)
  return (
    <div role="img" aria-label={score == null ? 'Deal score unavailable' : `Deal score ${score} out of 100, ${label ?? band!.label}`} style={{ width: size * 1.7 }} className="text-center">
      <svg viewBox="0 0 200 118" className="block w-full overflow-visible" aria-hidden="true">
        {BANDS.map((b, i) => <path key={b.label} d={arc(edges[i] + (i ? 1 : 0), edges[i + 1] - (i < 3 ? 1 : 0))} fill="none" stroke={b.colour} strokeWidth="13" strokeLinecap="butt" opacity={band === b ? 1 : 0.28} />)}
        {score != null && <><circle cx={mx} cy={my} r="9.5" fill="var(--color-slate-50)" stroke="var(--color-slate-900)" strokeWidth="3" className="dark:fill-slate-950 dark:stroke-white" /></>}
        <text x="100" y="96" textAnchor="middle" className="num fill-current" fontSize="46" fontWeight="600">{score ?? '–'}</text>
        <text x="100" y="114" textAnchor="middle" className="fill-slate-500" fontSize="11">out of 100</text>
      </svg>
      <p className={`-mt-1 text-sm font-semibold uppercase tracking-widest ${band?.text ?? 'text-slate-500'}`}>{label ?? band?.label ?? 'Not scored'}</p>
    </div>
  )
}

export function Meter({ label, value }: { label: string; value: number }) {
  return (
    <div className="h-1 rounded-full bg-slate-200 dark:bg-slate-800" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-1 rounded-full bg-slate-800 dark:bg-slate-200" style={{ width: `${value}%` }} />
    </div>
  )
}

/** Tooltip that works on hover and keyboard focus. */
export function Tip({ text, children }: { text: string; children: ReactNode }) {
  const id = useId()
  return (
    <span className="group relative inline-block">
      <span tabIndex={0} aria-describedby={id} className="cursor-help border-b border-dotted border-slate-400">{children}</span>
      <span id={id} role="tooltip" className="pointer-events-none absolute left-0 top-full z-20 mt-1 hidden w-56 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-normal normal-case tracking-normal text-white group-focus-within:block group-hover:block dark:bg-slate-100 dark:text-slate-900">{text}</span>
    </span>
  )
}

/** Kept for existing imports: the product illustration. */
export function ProductVisual({ category, className = '' }: { category?: string; className?: string }) {
  return <Illustration category={category} className={className} />
}
