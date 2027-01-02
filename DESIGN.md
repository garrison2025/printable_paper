# PrintablePaperPDF — Design System (K1 · Korab Classic)

## Visual Direction
**K1 · Korab Classic** — Tactile archival drafting studio inspired by precision Swiss stationery and architectural graph paper. Warm parchment ground with fine 20px architectural grid lines, fixed subtle compass-arc drafting geometry, deep slate-navy ink, and a signature crimson 8-point geometric compass-flower seal.

## Color Palette
| Token | Value | Usage |
| --- | --- | --- |
| `--bg-canvas` | `#F5EFE6` | Primary warm archival parchment page ground + 20px graph grid |
| `--bg-canvas-alt` | `#EFE7DB` | Secondary parchment wash / subtle container recess |
| `--bg-surface` | `#FAF6F0` | Elevated cards, control panels, and header/footer surfaces |
| `--bg-subtle` | `#EDE4D6` | Segmented tracks, chips, and table dividers |
| `--bg-stage` | `rgba(235, 226, 212, 0.58)` | Preview drafting bay behind the pure-white paper sheet |
| `--bg-paper` | `#FFFFFF` | Pure-white printable vector sheet surface |
| `--ink-primary` | `#1D2B36` | Deep slate-navy ink for headings, body, and primary pill CTAs |
| `--ink-secondary` | `#43515C` | Secondary copy, labels, and navigation links |
| `--ink-muted` | `#5C6872` | Captions, metadata, and tabular micro-labels |
| `--brand-primary` | `#1D2B36` | Primary brand ink and active controls |
| `--brand-accent` | `#B63B3B` | Crimson drafting seal, active borders, and signature accents |
| `--brand-accent-soft` | `rgba(182, 59, 59, 0.10)` | Soft crimson wash for active states and badges |
| `--brand-green` | `#1F6B4E` | Calibration active / success status ink |
| `--brand-green-bg` | `rgba(31, 107, 78, 0.10)` | Calibration active / success pill background |
| `--border-hairline` | `rgba(29, 43, 54, 0.14)` | Crisp structural hairlines across cards and panels |
| `--border-strong` | `rgba(29, 43, 54, 0.34)` | Focus rings, active pills, and emphasized dividers |

## Typography
- **Display & UI**: `'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`
- **Measurements & Readouts**: `'IBM Plex Mono', 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` with `font-variant-numeric: tabular-nums`

## Signature Geometry & Layout
- **Architectural Graph Ground**: Fixed `20px × 20px` fine grid (`rgba(29, 43, 54, 0.065)`) over `#F5EFE6`.
- **Compass Arc Backdrop (`.compass-bg.no-print`)**: Fixed non-interactive SVG arcs (`stroke="rgba(29, 43, 54, 0.22)"` and `0.55`) anchored behind page content; strictly hidden in `@media print`.
- **Brand Seal**: 8-point geometric compass-flower SVG emblem in `#B63B3B` with parchment center aperture.
- **Dot-Matrix Patch**: `radial-gradient(rgba(29, 43, 54, 0.34) 1.15px, transparent 1.15px)` at `8px 8px` paired with a `10×10px` crimson registration square on the hero.
- **Controls & Buttons**: Pill buttons (`border-radius: 999px`) for primary/secondary actions; tactile `12px` card radii; crisp `2px` sheet corners with soft elevation (`0 24px 56px -12px rgba(29, 43, 54, 0.18)`).

## Strict Print Safety (`@media print`)
When printing directly from the browser (`window.print()`), all site chrome—`.compass-bg`, `.korab-hero`, `.ad-slot`, `header`, `nav`, `footer`, `.controls-panel`, `.no-print`, `.site-header`, `.site-footer`, `.stage-toolbar`, `.preset-bar`, `.page-intro`, `.info-grid`, `.related-section`—is hidden with `display: none !important`, and `body` resets to pure `#FFFFFF` with `background-image: none !important` so only the exact-scale vector sheet prints.
