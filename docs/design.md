# Design system

Source: `frontend/src/index.css` (tokens) and `frontend/src/components/ui.tsx` (components).

## Identity
- **Wordmark**: "second" in regular weight, "life" in bold, with an open loop mark (a ring that restarts at a dot). Original vector, in `ui.tsx` (`Mark`, `Wordmark`) and the favicon.
- **Type**: Geist (text) and Geist Mono (every price, score and table figure, with tabular numerals so columns align). Both are SIL OFL 1.1, installed from npm and served from this app, so nothing loads from a third party.
- **Colour**: warm grey "paper and ink" neutrals; one accent, copper (`brand-*`), used for the mark, the active page, links on focus and the single most important figure (pay at most). Money, condition and risk use separate semantic colours (green, ochre, red) and always carry a text label; the deal score names its band in words.
- **Shape**: 3–8 px radii, hairline borders, no shadows except menus. Sections are separated by rules instead of boxes; boxes are reserved for forms and builds.
- **Dark mode**: designed as its own palette (warm near-black), not an inversion.
- **Product images**: original line illustrations per product category (`ProductVisual`). They are not photographs of the exact model; no third-party images are used.

## Components
Buttons (primary, accent, secondary, danger), fields, square labels (`Badge`), notices with a left rule, tables (`.spec-table`), stat figures, deal-score gauge, price strip, tooltip, loading skeleton, empty state, error notice. Focus rings are copper and 2 px; touch targets and contrast are checked by axe in `./sl e2e`.

## The operations page
`/operations` is intentionally a separate technical surface: monospace, dark console panels, engineering vocabulary. The rest of the product does not use it.

## Visual review
`frontend/e2e/visual.spec.ts` captures every page at desktop (1366), tablet (820) and mobile (390) in light mode and desktop in dark mode into `reports/visual/<pass>/`. `before/` is the original interface, `after/` the redesign. These were reviewed by the author of the change (an AI model) looking at the images, not by a human designer or usability testers. Known weak spots are in KNOWN_LIMITATIONS.md.
