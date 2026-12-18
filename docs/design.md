# Design system

Source: `frontend/src/index.css` (tokens) and `frontend/src/components/` (components).

## Identity
- **Wordmark**: "second" in medium weight, "life" in extra bold copper, next to an app-icon tile (ink rounded square with a copper loop that restarts at a dot). Original vector in `ui.tsx` (`Mark`, `Wordmark`) and the favicon.
- **Type**: Geist (text, and figures with tabular numerals so columns align) and Geist Mono (operations console and code only). Both SIL OFL 1.1, installed from npm and served from this app.
- **Colour**: warm grey neutrals; one accent, copper (`brand-*`), used for the mark, primary action, active states and the single most important figure (pay at most). Money, condition and risk use separate semantic colours and always carry a text label.
- **Surfaces**: raised cards (`.surface`: 1 px border, layered soft shadow, 14 px radius) for coherent blocks; flat bordered boxes for nested content. Hover lift (`.lift`) only on things you can open. Entrance animations are 150-350 ms.
- **Dark mode**: its own warm near-black palette; shadows give way to borders.
- **Illustrations**: `components/Illustration.tsx`, original two-tone hardware drawings for twelve categories, themed by CSS variables. Labelled "Category illustration, not a photo of this model" where shown large. See `ASSETS.md`.

## Components
Buttons (primary, accent, secondary, ghost, danger, optional icon), fields with optional/error text, `Badge`, `Notice` (icon and tone), `Empty` (icon, explanation, action), `Card`/`.surface`, `Stat`, `ScoreRing` (half dial, four bands, verdict written under it), `Meter`, tables (`.spec-table`, `.sticky-col` for mobile), icon set (`icons.tsx`).
Navigation: segmented primary links with a raised active state, Radix dropdown for "More", Radix dialog sheet on mobile, sun/moon theme toggle.

**Combobox** (`ProductSearch`): ARIA combobox with listbox popup; arrows, Home, End, Enter, Escape; server search returning 40 results with "showing N of M" (efficient paging instead of virtualisation); "rtx3080" is read as "rtx 3080"; one typo is tolerated by a local fallback; results grouped by category; matched words highlighted; loading, empty and error states.

**Charts** (`charts.tsx`, plain SVG at measured width so text never scales): `PriceDistribution` (histogram, sold vs asking, dollar axis, likely range, three markers, tooltip on hover and focus, HTML legend) and `Waterfall` (baseline, each adjustment, fair value, allowance for unverified checks, pay at most; bars start above zero and say so).

## The report
Hero (illustration, specs, score dial, recommendation), then distribution and waterfall beside negotiation tiers and risks, then inspection assistant and alternatives. `recommend()` in `Report.tsx` turns asking, fair value and maximum price into one recommendation and explains any gap between verdict, score and maximum price.

## Other pages
Landing is a working analyzer with an example report. Best value is a buying guide (budget filter, sort, top three, compare selection). Upgrade is a guided four-step flow with a hardware summary. Watchlist, Portfolio and Selling advisor have onboarding empty states and populated layouts using only stored data. Used vs new is its own page, linked from the main navigation and the report. Settings is split into preferences, data management, sources and licensing, and privacy.

## The operations page
`/operations` is intentionally a separate technical surface: monospace, dark console panels. Refinements use measured data only: status bar, queue bars, latency line from the last finished jobs, dead-letter count.

## Visual review
`frontend/e2e/visual.spec.ts` captures every page at 1440, 1280, 820 and 390 px in light and dark. Empty states are captured by answering list endpoints with empty lists in the browser only (stored data is untouched); populated states use DEMO records, labelled demo in the interface. `reports/visual/final/{empty,populated}` is the last pass (a subset is committed). `frontend/e2e/keyboard.spec.ts` covers combobox keyboard use, the mobile menu and delete dialogs (focus trap and restore), focus indicators and target size on the landing page. This was reviewed by an AI model looking at the images and driving the keyboard, not by a human designer or assistive-technology users.

## Regenerating screenshots and the walkthrough video
These are manual tools, not part of `./sl e2e`; they need the running stack (`./sl up`, `./sl seed`).
```bash
cd frontend
VISUAL_PASS=final npx playwright test e2e/visual.spec.ts   # every page, 4 viewports, light and dark -> reports/visual/final (git-ignored)
npx playwright test e2e/app.spec.ts                        # refreshes docs/screenshots/*.png
npx playwright test e2e/demo.spec.ts                       # re-records docs/demo.webm
```
