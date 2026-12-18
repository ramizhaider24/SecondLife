import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react'

/** Brand mark: a loop that is open at the top right, with a dot where it continues. "Second", then "life". */
export function Mark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M24.5 12.9A9 9 0 1 1 19.1 7.5" stroke="var(--color-brand-500)" strokeWidth="3" fill="none" />
      <circle cx="23.4" cy="8.6" r="2.4" fill="var(--color-brand-500)" />
    </svg>
  )
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <Mark />
      <span className="text-[1.05rem] leading-none tracking-tight"><span className="font-normal">second</span><span className="font-bold">life</span></span>
    </span>
  )
}

/** A section of a page. Plain by default (a rule and a heading); `boxed` adds a hairline border for forms and tables. */
export function Card({ title, children, className = '', actions, boxed = false }: { title?: string; children: ReactNode; className?: string; actions?: ReactNode; boxed?: boolean }) {
  return (
    <section className={`${boxed ? 'rounded-xl border border-slate-200 p-4 dark:border-slate-800' : 'border-t border-slate-300 pt-3 dark:border-slate-700'} ${className}`}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          {title && <h2 className="text-sm font-semibold">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}

export function Button({ variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'accent' | 'secondary' | 'danger' }) {
  const styles = {
    primary: 'bg-slate-900 text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white',
    accent: 'bg-brand-600 text-white hover:bg-brand-700 dark:bg-brand-500 dark:text-slate-950 dark:hover:bg-brand-300',
    secondary: 'border border-slate-300 bg-transparent hover:border-slate-400 hover:bg-slate-100 dark:border-slate-700 dark:hover:border-slate-500 dark:hover:bg-slate-800',
    danger: 'bg-bad text-white hover:opacity-90',
  }[variant]
  return <button type="button" className={`rounded-md px-3.5 py-2 text-sm font-medium transition-colors active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`} {...props} />
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">{label}</label>
      {children(id)}
      {hint && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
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
  return <span className={`inline-block rounded-sm border px-1.5 py-px text-[0.6875rem] font-semibold uppercase tracking-wide ${tones[tone]}`}>{children}</span>
}

export function Notice({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <div role={tone === 'bad' ? 'alert' : 'status'} className={`rounded-md border-l-[3px] border-y border-r px-3.5 py-2.5 text-sm ${tones[tone]}`}>{children}</div>
}

export function ErrorNotice({ error }: { error: unknown }) {
  return error ? <Notice tone="bad">{error instanceof Error ? error.message : String(error)}</Notice> : null
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 px-5 py-8 text-center dark:border-slate-700">
      <p className="font-semibold">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-sm text-slate-600 dark:text-slate-400">{children}</p>}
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

export function PageHeader({ title, lead, actions }: { title: string; lead?: string; actions?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {lead && <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-400">{lead}</p>}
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

/** The deal score: a large number on a four-band scale with a marker. The band name is always written out. */
export function ScoreRing({ score, size = 140 }: { score: number | null; size?: number }) {
  const band = score == null ? null : BANDS.find((b) => score < b.to)!
  return (
    <div role="img" aria-label={score == null ? 'Deal score unavailable' : `Deal score ${score} out of 100, ${band!.label}`} style={{ width: size * 1.5 }}>
      <div className="flex items-baseline gap-1">
        <span className={`num text-6xl font-semibold leading-none ${band?.text ?? ""}`}>{score ?? '–'}</span>
        <span className="num text-sm text-slate-500">/100</span>
      </div>
      <div className="relative mt-3 flex h-1.5 gap-0.5" aria-hidden="true">
        {BANDS.map((b, i) => <span key={b.label} className="flex-1 rounded-[1px]" style={{ background: b.colour, opacity: band === b ? 1 : 0.28, flexGrow: [45, 15, 15, 25][i] }} />)}
        {score != null && <span className="absolute -top-1 h-3.5 w-0.5 bg-slate-900 dark:bg-white" style={{ left: `calc(${score}% - 1px)` }} />}
      </div>
      <p className={`mt-1.5 text-xs font-medium uppercase tracking-wider ${band?.text ?? "text-slate-500"}`}>{band?.label ?? 'Not scored'}</p>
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

const GLYPHS: Record<string, ReactNode> = {
  GPU: <><rect x="6" y="18" width="84" height="32" rx="3" /><circle cx="30" cy="34" r="10" /><circle cx="62" cy="34" r="10" /><path d="M12 50v6h40v-6M14 24h-6" /></>,
  CPU: <><rect x="24" y="14" width="48" height="48" rx="3" /><rect x="36" y="26" width="24" height="24" /><path d="M32 14V6M48 14V6M64 14V6M32 62v8M48 62v8M64 62v8M24 30h-8M24 46h-8M72 30h8M72 46h8" /></>,
  MOTHERBOARD: <><rect x="12" y="8" width="72" height="62" rx="3" /><rect x="22" y="18" width="20" height="20" /><path d="M54 18v22M62 18v22M70 18v22M22 48h50M22 58h50" /></>,
  RAM: <><rect x="6" y="22" width="84" height="26" rx="2" /><path d="M16 28h10v14H16zM34 28h10v14H34zM52 28h10v14H52zM70 28h10v14H70zM10 48v6M86 48v6M20 48v6M30 48v6M40 48v6M50 48v6M60 48v6M70 48v6M80 48v6" /></>,
  STORAGE: <><rect x="14" y="16" width="68" height="40" rx="3" /><rect x="22" y="24" width="22" height="24" /><circle cx="68" cy="28" r="2" /><path d="M56 44h18" /></>,
  PSU: <><rect x="14" y="12" width="68" height="50" rx="3" /><circle cx="48" cy="37" r="16" /><path d="M48 21v32M32 37h32" /></>,
  CASE: <><rect x="22" y="6" width="52" height="66" rx="3" /><rect x="30" y="14" width="36" height="30" /><circle cx="48" cy="58" r="4" /></>,
  COOLER: <><circle cx="48" cy="38" r="26" /><circle cx="48" cy="38" r="5" /><path d="M48 33c-2-12 8-14 8-6M53 38c12-2 14 8 6 8M48 43c2 12-8 14-8 6M43 38c-12 2-14-8-6-8" /></>,
  MONITOR: <><rect x="8" y="10" width="80" height="48" rx="3" /><path d="M36 68h24M48 58v10" /></>,
  LAPTOP: <><rect x="20" y="14" width="56" height="38" rx="2" /><path d="M8 58h80l-6 6H14z" /></>,
  DESKTOP: <><rect x="30" y="6" width="36" height="62" rx="2" /><path d="M38 16h20M38 24h20M44 58h8" /></>,
  PHONE: <><rect x="30" y="6" width="36" height="66" rx="6" /><path d="M42 12h12" /></>,
  CONSOLE: <><rect x="10" y="26" width="76" height="24" rx="4" /><path d="M20 38h24M70 38h6" /></>,
}

/** Original line illustration of a kind of product. It stands for the category, not for the exact model. */
export function ProductVisual({ category, className = '' }: { category?: string; className?: string }) {
  const glyph = GLYPHS[(category ?? '').toUpperCase()] ?? GLYPHS.DESKTOP
  return (
    <svg viewBox="0 0 96 76" role="img" aria-label={`${category ? category.toLowerCase() : 'product'} illustration`} className={`text-slate-700 dark:text-slate-300 ${className}`}
      fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {glyph}
    </svg>
  )
}
