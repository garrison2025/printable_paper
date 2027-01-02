# PrintablePaperPDF — Exact-Scale Printable Paper & Virtual Canvas Studio

100% client-side static web application (Astro SSG + TypeScript + `pdf-lib` + IndexedDB) for generating exact-scale vector printable papers and sketching on an interactive online grid canvas.

## Features
- **32 Dedicated Printable Paper & Tool Pages + 4 Compliance Pages** (complete V1.2 `SEO_KEYWORD_MAP`).
- **True Vector PDF Engine (`pdf-lib`)**: Exact physical `pt`/`mm`/`in` geometry (`1 in = 72 pt`, `1 mm = 2.83464567 pt`), never rasterized.
- **Printer X/Y Scale Calibration (`/print-calibration/`)**: Printable 100mm & 4-inch calibration sheet, automatic `scaleFactor = target / measured` bounded to `[0.90, 1.10]`, multi-printer profiles stored in `localStorage`.
- **Fixed Spacing & Fixed Rows×Cols Modes**: Switch seamlessly between physical spacing (`1/4"`, `5mm`, `1cm`, etc.) and exact grid counts (`20×20`, `30×40`, `100×100`).
- **Batch Multi-Page PDF**: `1 / 5 / 10 / 20 / 50 / 100` or custom pages, binding margin, duplex mirror margins, optional page numbers.
- **Floor Plan Scale & Built-In Tiled Print (`/floor-plan-graph-paper/`)**: Real room dimensions + architectural scale fit verification + automatic multi-page tiled PDF export with overlap zones, crop marks, and `R1-C2` tile labels.
- **Interactive Virtual Graph Paper (`/virtual-graph-paper/`)**: Grid-snap lines, cell fill, freehand pen, eraser, 30-step undo/redo, axis & coordinate labels, explicit `Draw / Pan & Zoom` touch toggle, **IndexedDB** multi-project storage, JSON import/export, URL Hash sharing, PNG & vector PDF export.
- **Build-Time Static PNG Previews & Image Sitemap**: Pure-Node PNG generator (`scripts/generate-previews.mjs`) produces 32 crisp white-background previews for Google Image Pack.

## Quick Start
```bash
npm install
npm run dev
```

## Build & QA Audit
```bash
# Preview build (default: noindex protection enabled)
npm run check

# Production build (after physical print check & custom domain binding)
SITE_URL=https://printablepaperpdf.com PUBLIC_CONTACT_EMAIL=contact@printablepaperpdf.com SITE_INDEXABLE=true npm run check
```

Use the actual support address and verified HTTPS origin in production. Keep preview builds non-indexable. Check both axes on a physical print at 100% and record printer, OS, paper, settings and measurements before launch.

## Browser regression checks

After building, install Playwright for Python, Chromium and PyMuPDF as in the CI workflow. Run `python tests/browser.py`. Set `CHROMIUM_PATH` to use a local browser. The test serves dist on loopback only, downloads all 32 PDF types, and checks print scale, project persistence, failure messaging, mobile overflow and export limits.

The export limit is 200 sheets. Above 50 sheets the UI warns about memory use, and above 100 sheets it requests confirmation. Tiling reserves at least 10 mm of symmetric margin for labels and guides. IndexedDB keeps the last 5 downloaded configurations and up to 20 favorites per generator. Undo history stays with each canvas project. The most recent deletion can be restored until the page closes.
