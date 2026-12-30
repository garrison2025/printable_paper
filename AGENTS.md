# AGENTS.md — Printable Paper & Virtual Canvas Studio

1. **Architecture**: 100% browser-local static site (Astro SSG + TypeScript + `pdf-lib` + native SVG + IndexedDB + localStorage). Zero backend, zero database, zero paid APIs.
2. **Design System**: Follow `DESIGN.md` strictly. Tactile drafting-desk palette, tabular numerals, print-safe CSS (`@media print` hides chrome & ads), zero generic AI gradients or UI emojis.
3. **Physical Scale Accuracy**: `1 inch = 72 pt`, `1 mm = 2.83464567 pt`. Printer X/Y calibration compensation `scaleFactor = target / measured` is strictly bounded to `[0.90, 1.10]` (`90.91mm–111.11mm` for 100mm ruler). Never rasterize vector PDFs.
4. **SEO & Route Discipline**: Maintain `SEO-GEO-PROJECT-BRIEF.md` and `src/data/pages.ts` as single source of truth (32 tool pages + 4 compliance pages). Config sharing uses URL Hash; never block query params in `robots.txt`; filter internal links by `published === true`.
5. **Scope Isolation**: Math pages are blank grids only; music pages are blank staff/guitar tab only (no piano keyboards or chord charts). English-only until explicit owner approval.
6. **Verification**: Run `npm run check` (`test:math` + `build` + `qa:audit`) before any release. Preview builds stay `noindex` until physical print verification (`<= ±0.5mm / 100mm`) and custom domain binding.
