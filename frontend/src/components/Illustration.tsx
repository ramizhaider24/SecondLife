import type { ReactNode } from 'react'

/* Original illustrations drawn for this project (see docs/ASSETS.md). They show a kind of product, never a specific model.
   Colours come from three custom properties so the same drawings work in light and dark mode:
   --b body, --b2 shaded body, --l line, --a accent. */
const S = { stroke: 'var(--l)', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const ART: Record<string, ReactNode> = {
  GPU: <g {...S}>
    <rect x="14" y="34" width="124" height="44" rx="5" fill="var(--b)" />
    <rect x="14" y="68" width="124" height="10" rx="3" fill="var(--b2)" />
    <circle cx="48" cy="54" r="17" fill="var(--b2)" /><circle cx="48" cy="54" r="4" fill="var(--a)" stroke="none" />
    <circle cx="100" cy="54" r="17" fill="var(--b2)" /><circle cx="100" cy="54" r="4" fill="var(--a)" stroke="none" />
    <path d="M48 37v6M48 65v6M31 54h6M59 54h6M100 37v6M100 65v6M83 54h6M111 54h6" />
    <rect x="138" y="30" width="8" height="52" rx="1.5" fill="var(--b2)" />
    <path d="M24 78v10h56V78M92 78v10h4" /><path d="M26 88h4M34 88h4M42 88h4M50 88h4M58 88h4M66 88h4M74 88h4" />
    <path d="M20 40h8" stroke="var(--a)" strokeWidth="2.4" />
  </g>,
  CPU: <g {...S}>
    <rect x="42" y="22" width="68" height="68" rx="6" fill="var(--b2)" />
    <path d="M52 22v-9M64 22v-9M76 22v-9M88 22v-9M100 22v-9M52 90v9M64 90v9M76 90v9M88 90v9M100 90v9M42 32h-9M42 44h-9M42 56h-9M42 68h-9M42 80h-9M110 32h9M110 44h9M110 56h9M110 68h9M110 80h9" />
    <rect x="54" y="34" width="44" height="44" rx="4" fill="var(--b)" />
    <path d="M62 44h28M62 56h28M62 68h18" stroke="var(--a)" strokeWidth="2" />
    <path d="M46 26l5 5" />
  </g>,
  MOTHERBOARD: <g {...S}>
    <rect x="30" y="10" width="92" height="96" rx="5" fill="var(--b)" />
    <rect x="44" y="22" width="30" height="30" rx="3" fill="var(--b2)" /><rect x="50" y="28" width="18" height="18" rx="2" fill="var(--a)" stroke="none" opacity=".85" />
    <path d="M86 20v40M92 20v40M98 20v40M104 20v40" strokeWidth="3" />
    <rect x="42" y="64" width="68" height="7" rx="2" fill="var(--b2)" /><rect x="42" y="78" width="68" height="7" rx="2" fill="var(--b2)" /><rect x="42" y="92" width="40" height="7" rx="2" fill="var(--b2)" />
    <circle cx="112" cy="95" r="3" /><path d="M36 14h10M36 18h6" />
  </g>,
  RAM: <g {...S}>
    <rect x="12" y="34" width="128" height="44" rx="4" fill="var(--b)" />
    <rect x="12" y="34" width="128" height="9" rx="3" fill="var(--a)" stroke="none" opacity=".9" />
    {[24, 50, 76, 102].map((x) => <rect key={x} x={x} y="50" width="20" height="16" rx="2" fill="var(--b2)" />)}
    <path d="M12 78v8h128v-8" fill="var(--b2)" />
    {Array.from({ length: 17 }, (_, i) => <path key={i} d={`M${18 + i * 7.2} 80v5`} />)}
    <path d="M70 78v8" strokeWidth="2.4" />
  </g>,
  STORAGE: <g {...S}>
    <rect x="12" y="38" width="128" height="40" rx="4" fill="var(--b)" />
    <rect x="22" y="46" width="44" height="24" rx="2" fill="var(--b2)" /><path d="M28 54h32M28 62h20" stroke="var(--a)" strokeWidth="2" />
    <rect x="76" y="46" width="22" height="24" rx="2" fill="var(--b2)" /><rect x="104" y="46" width="22" height="24" rx="2" fill="var(--b2)" />
    <path d="M140 46v24" strokeWidth="3" /><circle cx="18" cy="58" r="2.5" fill="var(--b2)" />
  </g>,
  PSU: <g {...S}>
    <rect x="22" y="20" width="108" height="76" rx="6" fill="var(--b)" />
    <circle cx="76" cy="58" r="28" fill="var(--b2)" /><circle cx="76" cy="58" r="22" /><circle cx="76" cy="58" r="14" /><circle cx="76" cy="58" r="5" fill="var(--a)" stroke="none" />
    <path d="M76 36v44M54 58h44M60 42l32 32M92 42 60 74" opacity=".6" />
    <rect x="30" y="28" width="14" height="8" rx="2" fill="var(--b2)" /><path d="M110 82h14" strokeWidth="2.4" />
  </g>,
  CASE: <g {...S}>
    <rect x="42" y="8" width="68" height="100" rx="7" fill="var(--b)" />
    <rect x="50" y="16" width="42" height="64" rx="3" fill="var(--b2)" />
    <circle cx="71" cy="38" r="9" /><circle cx="71" cy="62" r="9" /><circle cx="71" cy="38" r="2" fill="var(--a)" stroke="none" /><circle cx="71" cy="62" r="2" fill="var(--a)" stroke="none" />
    <path d="M98 16v64" strokeWidth="3" /><rect x="52" y="90" width="38" height="8" rx="2" fill="var(--b2)" /><circle cx="100" cy="94" r="2.4" fill="var(--a)" stroke="none" />
  </g>,
  COOLER: <g {...S}>
    <rect x="44" y="12" width="64" height="88" rx="6" fill="var(--b2)" />
    {[22, 30, 38, 46, 54, 62, 70, 78, 86].map((y) => <path key={y} d={`M44 ${y}h64`} />)}
    <rect x="30" y="38" width="92" height="40" rx="10" fill="var(--b)" /><circle cx="76" cy="58" r="14" /><circle cx="76" cy="58" r="3.500" fill="var(--a)" stroke="none" />
    <path d="M76 44c6 0 8 6 4 10M90 58c0 6-6 8-10 4M76 72c-6 0-8-6-4-10M62 58c0-6 6-8 10-4" />
  </g>,
  MONITOR: <g {...S}>
    <rect x="14" y="12" width="124" height="74" rx="6" fill="var(--b)" />
    <rect x="21" y="19" width="110" height="58" rx="2" fill="var(--b2)" />
    <path d="M30 66l22-18 16 12 22-26 32 32" stroke="var(--a)" strokeWidth="2" fill="none" />
    <path d="M66 86l-5 18h30l-5-18" fill="var(--b2)" /><path d="M50 104h52" strokeWidth="2.4" />
  </g>,
  LAPTOP: <g {...S}>
    <rect x="32" y="16" width="88" height="60" rx="5" fill="var(--b)" />
    <rect x="38" y="22" width="76" height="48" rx="2" fill="var(--b2)" /><path d="M46 60l16-14 12 8 16-18 20 24" stroke="var(--a)" strokeWidth="2" fill="none" />
    <path d="M12 82h128l-8 14a4 4 0 0 1-3.500 2H23.500A4 4 0 0 1 20 96l-8-14Z" fill="var(--b)" /><path d="M62 90h28" strokeWidth="2.4" />
  </g>,
  DESKTOP: <g {...S}>
    <rect x="52" y="10" width="48" height="96" rx="6" fill="var(--b)" />
    <rect x="60" y="20" width="32" height="6" rx="2" fill="var(--b2)" /><rect x="60" y="32" width="32" height="6" rx="2" fill="var(--b2)" />
    <circle cx="76" cy="66" r="10" fill="var(--b2)" /><circle cx="76" cy="66" r="2.500" fill="var(--a)" stroke="none" /><path d="M62 94h28" strokeWidth="2.4" />
  </g>,
  PHONE: <g {...S}>
    <rect x="52" y="6" width="48" height="104" rx="9" fill="var(--b)" />
    <rect x="57" y="13" width="38" height="88" rx="4" fill="var(--b2)" />
    <path d="M68 20h16" strokeWidth="2.4" /><path d="M62 40h28M62 50h20" stroke="var(--a)" strokeWidth="2" /><rect x="62" y="62" width="28" height="26" rx="3" /><path d="M70 104h12" />
  </g>,
  CONSOLE: <g {...S}>
    <path d="M18 70c0-26 8-46 26-46h6v70h-6c-14 0-26-6-26-24Z" fill="var(--b)" /><path d="M44 24h66c14 0 24 12 24 28v14c0 16-10 28-24 28H44V24Z" fill="var(--b2)" />
    <path d="M60 34v60" /><circle cx="108" cy="46" r="5" fill="var(--a)" stroke="none" /><path d="M76 74h40" strokeWidth="2.400" /><path d="M76 82h24" />
  </g>,
}
ART.TABLET = ART.PHONE
ART.OTHER = ART.DESKTOP

export function Illustration({ category, className = '', label = true }: { category?: string; className?: string; label?: boolean }) {
  const key = (category ?? '').toUpperCase()
  const art = ART[key] ?? ART.OTHER
  return (
    <svg viewBox="0 0 152 116" role={label ? 'img' : undefined} aria-hidden={label ? undefined : true}
      aria-label={label ? `${key ? key.toLowerCase() : 'electronics'} illustration, not a photo of this model` : undefined}
      className={`[--a:var(--color-brand-600)] [--b2:var(--color-slate-200)] [--b:var(--color-slate-100)] [--l:var(--color-slate-700)] dark:[--a:var(--color-brand-500)] dark:[--b2:var(--color-slate-700)] dark:[--b:var(--color-slate-800)] dark:[--l:var(--color-slate-400)] ${className}`}>
      {art}
    </svg>
  )
}

/** The illustration on a soft tile: the standard way to show a product in lists and cards. */
export function ProductTile({ category, className = '' }: { category?: string; className?: string }) {
  return (
    <div className={`grid place-items-center rounded-xl bg-gradient-to-b from-slate-100 to-slate-200/60 ring-1 ring-inset ring-slate-200 dark:from-slate-800 dark:to-slate-900 dark:ring-slate-700 ${className}`}>
      <Illustration category={category} className="h-[86%] w-auto max-w-[92%]" />
    </div>
  )
}
