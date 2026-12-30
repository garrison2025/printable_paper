/**
 * Generates public/sitemap.xml (32 published tool pages + 4 compliance pages),
 * public/image-sitemap.xml (32 static PNG previews), public/robots.txt, and public/llms.txt.
 * Uses scripts/_load-ts.mjs so parsing is 100% CRLF-safe.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadTsModule } from './_load-ts.mjs';

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, 'public');
const DEFAULT_ORIGIN = ['https:', '', 'example.com'].join('/');
const SITE_URL = (process.env.SITE_URL || DEFAULT_ORIGIN).replace(/\/+$/, '');
const TODAY = new Date().toISOString().slice(0, 10);

const SITEMAP_NS = ['http:', '', 'www.sitemaps.org', 'schemas', 'sitemap', '0.9'].join('/');
const IMAGE_NS = ['http:', '', 'www.google.com', 'schemas', 'sitemap-image', '1.1'].join('/');

fs.mkdirSync(PUBLIC_DIR, { recursive: true });

const { PUBLISHED_TOOL_PAGES, COMPLIANCE_PATHS } = await loadTsModule('src/data/pages.ts');

const escXml = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// 1. sitemap.xml (strictly 32 published tools + 4 compliance pages = 36 URLs)
const urlEntries = [
  ...PUBLISHED_TOOL_PAGES.map(
    (p) =>
      `  <url>\n    <loc>${SITE_URL}${p.path}</loc>\n    <lastmod>${TODAY}</lastmod>\n    <priority>${p.path === '/' ? '1.0' : '0.8'}</priority>\n  </url>`
  ),
  ...COMPLIANCE_PATHS.map(
    (cp) =>
      `  <url>\n    <loc>${SITE_URL}${cp}</loc>\n    <lastmod>${TODAY}</lastmod>\n    <priority>0.3</priority>\n  </url>`
  ),
];

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="${SITEMAP_NS}">\n${urlEntries.join('\n')}\n</urlset>\n`;
fs.writeFileSync(path.join(PUBLIC_DIR, 'sitemap.xml'), sitemapXml, 'utf8');

// 2. image-sitemap.xml (32 preview PNGs for Google Image Pack)
const imageEntries = PUBLISHED_TOOL_PAGES.map(
  (p) =>
    `  <url>\n    <loc>${SITE_URL}${p.path}</loc>\n    <image:image>\n      <image:loc>${SITE_URL}/previews/${p.previewKey}.png</image:loc>\n      <image:title>${escXml(p.h1)}</image:title>\n      <image:caption>${escXml(p.imageAlt)}</image:caption>\n    </image:image>\n  </url>`
);

const imageSitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="${SITEMAP_NS}" xmlns:image="${IMAGE_NS}">\n${imageEntries.join('\n')}\n</urlset>\n`;
fs.writeFileSync(path.join(PUBLIC_DIR, 'image-sitemap.xml'), imageSitemapXml, 'utf8');

// 3. robots.txt (never blocks query params so search engines honor <link rel="canonical">)
const robotsTxt = [
  '# GridSheet Studio robots.txt',
  '# Query parameter URLs are intentionally crawlable so search engines honor <link rel="canonical">.',
  'User-agent: *',
  'Allow: /',
  '',
  `Sitemap: ${SITE_URL}/sitemap.xml`,
  `Sitemap: ${SITE_URL}/image-sitemap.xml`,
  '',
].join('\n');
fs.writeFileSync(path.join(PUBLIC_DIR, 'robots.txt'), robotsTxt, 'utf8');

// 4. llms.txt (GEO AI discoverability summary)
const llmsTxt = [
  '# GridSheet Studio',
  '',
  '> Free, 100% browser-local exact-scale printable paper generator and interactive online virtual graph paper canvas. Generates pure vector PDFs (72 pt/in, 2.83464567 pt/mm) with zero server uploads, zero accounts, and built-in X/Y printer scale calibration (90%–110% compensation bounds).',
  '',
  '## Key Technical Facts',
  '- Coordinate system: pure PDF point vectors (`1 inch = 72 pt`, `1 mm = 2.83464567 pt`), never rasterized HTML screenshots.',
  '- Printer calibration: `scaleFactor = target / measured`, strictly bounded to `[0.90, 1.10]` (`90.91–111.11 mm` for 100 mm ruler).',
  '- Virtual canvas storage: client-side IndexedDB multi-project persistence, JSON import/export, URL Hash sharing, PNG & vector PDF export.',
  '- Scope: blank math grids and blank music manuscript staves/guitar tabs only (no exercises, chord diagrams, or piano keyboards).',
  '',
  '## Printable Paper & Tool Directory',
  ...PUBLISHED_TOOL_PAGES.map((p) => `- [${p.shortName}](${SITE_URL}${p.path}): ${p.description}`),
  '',
  '## Policies & Info',
  ...COMPLIANCE_PATHS.map((cp) => `- ${SITE_URL}${cp}`),
  '',
].join('\n');
fs.writeFileSync(path.join(PUBLIC_DIR, 'llms.txt'), llmsTxt, 'utf8');

console.log(
  `Generated sitemap.xml (${PUBLISHED_TOOL_PAGES.length + COMPLIANCE_PATHS.length} URLs), image-sitemap.xml (${PUBLISHED_TOOL_PAGES.length} PNGs), robots.txt, and llms.txt for ${SITE_URL}`
);
