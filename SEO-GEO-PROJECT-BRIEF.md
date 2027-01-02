# SEO-GEO-PROJECT-BRIEF.md — Printable Paper & Virtual Canvas Studio

- **Approved Source**: `printable_paper_virtual_canvas_studio_v1_0.md` (V1.2 Final Approved GO Blueprint, 2026-12-27)
- **Language Policy**: English-only initial release (`en`). Multi-language directories (`/es/`, `/pt/`, `/de/`, `/fr/`, `/zh/`) are **NOT authorized** until Day 270 traffic gates pass and explicit owner approval is granted.
- **Indexation Policy**:
  - Production (`https://printablepaperpdf.com`, default when `SITE_INDEXABLE !== 'false'`): `index, follow`, self-referencing `<link rel="canonical">`.
  - Preview (`*.pages.dev` or `SITE_INDEXABLE=false`): `*.pages.dev` stays non-indexable via `public/_headers` (`X-Robots-Tag: noindex, nofollow`), and `SITE_INDEXABLE=false` forces `<meta name="robots" content="noindex, nofollow" />`.
- **Parameter URL Policy**:
  - Tool configuration sharing uses **URL Hash** (`#pages=10&color=gray`) to prevent duplicate crawlable URLs.
  - `robots.txt` MUST NOT disallow query parameters so crawlers can fetch and obey `<link rel="canonical">`.
- **Sitemap Scope**: Strictly 32 canonical tool pages + 4 compliance pages (`/about/`, `/privacy/`, `/terms/`, `/contact/`) = 36 URLs, plus `image-sitemap.xml` covering 32 static white-background PNG previews.
- **Differentiation & Anti-Thin Rules**:
  - Each of the 32 tool pages has a unique primary keyword intent, unique Title/H1/Meta Description, pre-configured live vector generator, exact grid/cell count metrics, independent high-res white-background PNG preview (`ImageObject` schema), real-world use cases, and tailored printing tips.
  - Classroom math pages (`/math-grid-paper/`, `/coordinate-plane-paper/`, `/multiplication-grid/`) are strictly blank grids/tables (zero math exercises/worksheets).
  - Music pages (`/printable-staff-paper/`, `/printable-guitar-tab-paper/`) are strictly blank staves/tablature (zero chord diagrams or piano keyboards).
- **Internal Linking Rule**:
  - Route registry (`src/data/pages.ts`) tracks `published: boolean`. Internal link components filter strictly to `published === true`, and `npm run qa:audit` enforces 0 dead links across the entire built site.
