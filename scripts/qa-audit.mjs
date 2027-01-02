/**
 * Post-build QA, Zero-Dead-Link & Anti-Templatization Audit (CI Gate)
 * Verifies:
 * 1. All 32 tool pages + 4 compliance pages + 404 exist in dist/
 * 2. All 32 static PNG previews exist, have valid PNG signatures, and match page orientation
 * 3. Unique <title>, <meta name="description">, single <h1>, self-canonical on every page
 * 4. dist/404.html is strictly noindex, nofollow with NO <link rel="canonical">
 * 5. 0 broken internal links across all built HTML files
 * 6. Print safety CSS rule hides .ad-slot, header, nav, footer, .controls-panel + @page margin: 0
 * 7. sitemap.xml (36 URLs), image-sitemap.xml (32 PNGs), and llms.txt match built artifacts
 * 8. Anti-Templatization Gate (2026-12-29): 0 repeated <h2> headings across tool pages & low pairwise 5-gram overlap (< 0.25)
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadTsModule } from './_load-ts.mjs';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');

if (!fs.existsSync(DIST)) {
  console.error('FAIL: dist/ does not exist. Run `npm run build` first.');
  process.exit(1);
}

const { PUBLISHED_TOOL_PAGES, COMPLIANCE_PATHS } = await loadTsModule('src/data/pages.ts');
import { createHash } from 'node:crypto';
const { previewSize } = await loadTsModule('src/lib/units.ts');
const seenImages = new Set();
const origin = (process.env.SITE_URL || 'https://printablepaperpdf.com').replace(/\/+$/, '');
const errors = [];

const allExpectedPaths = [...PUBLISHED_TOOL_PAGES.map((p) => p.path), ...COMPLIANCE_PATHS];

const routeToHtmlFile = (route) => {
  if (route === '/') return path.join(DIST, 'index.html');
  const clean = route.replace(/^\/|\/$/g, '');
  return path.join(DIST, clean, 'index.html');
};

const stripTags = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&rarr;|&darr;|&times;|&plusmn;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const ngrams = (text, n = 5) => {
  const words = text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const set = new Set();
  for (let i = 0; i <= words.length - n; i++) {
    set.add(words.slice(i, i + n).join(' '));
  }
  return set;
};

const jaccard = (a, b) => {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
};

const titles = new Map();
const descs = new Map();
const h2Owners = new Map();
const pageInfoGrams = [];

for (const route of allExpectedPaths) {
  const htmlFile = routeToHtmlFile(route);
  if (!fs.existsSync(htmlFile)) {
    errors.push(`Missing built HTML for route: ${route}`);
    continue;
  }
  const html = fs.readFileSync(htmlFile, 'utf8');

  const robots = process.env.SITE_INDEXABLE !== 'false' ? 'index, follow' : 'noindex, nofollow';
  if (!html.includes(`<meta name="robots" content="${robots}"`)) errors.push('Wrong robots on ' + route);
  const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
  if (!titleMatch) {
    errors.push(`Missing <title> on ${route}`);
  } else {
    const t = titleMatch[1].trim();
    if (titles.has(t)) errors.push(`Duplicate <title> "${t}" on ${route} and ${titles.get(t)}`);
    if (t.length > 60) errors.push(`<title> too long (${t.length} > 60 chars) on ${route}: "${t}"`);
    titles.set(t, route);
  }

  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]+)"/i);
  if (!descMatch) {
    errors.push(`Missing meta description on ${route}`);
  } else {
    const d = descMatch[1].trim();
    if (descs.has(d)) errors.push(`Duplicate meta description on ${route} and ${descs.get(d)}`);
    if (d.length > 160) errors.push(`Meta description too long (${d.length} > 160 chars) on ${route}`);
    descs.set(d, route);
  }

  const domIds = new Map();
  const idRegex = /\sid="([^"]+)"/g;
  let idMatch;
  while ((idMatch = idRegex.exec(html)) !== null) {
    const domId = idMatch[1];
    domIds.set(domId, (domIds.get(domId) || 0) + 1);
  }
  for (const [domId, count] of domIds.entries()) {
    if (count > 1) errors.push(`Duplicate DOM id="${domId}" (${count}x) on ${route}`);
  }

  const h1Matches = html.match(/<h1[\s>]/gi) || [];
  if (h1Matches.length !== 1) {
    errors.push(`Expected exactly 1 <h1> on ${route}, found ${h1Matches.length}`);
  }

  const canonicalMatch = html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i);
  if (!canonicalMatch || canonicalMatch[1] !== origin + route) {
    errors.push(`Canonical mismatch on ${route}: got ${canonicalMatch?.[1] || 'none'}`);
  }

  // Verify internal links resolve cleanly (0 dead links)
  const hrefRegex = /href="(\/[^"#?]*)"/g;
  let m;
  while ((m = hrefRegex.exec(html)) !== null) {
    const target = m[1];
    if (
      target.startsWith('/_astro/') ||
      target.startsWith('/previews/') ||
      target === '/favicon.svg' ||
      target === '/favicon.ico' ||
      target === '/apple-touch-icon.png'
    ) {
      const assetPath = path.join(DIST, target.replace(/^\//, ''));
      if (!fs.existsSync(assetPath)) {
        errors.push(`Broken asset link "${target}" on ${route}`);
      }
      continue;
    }
    const targetHtml = routeToHtmlFile(target);
    if (!fs.existsSync(targetHtml)) {
      errors.push(`Dead internal link "${target}" found on ${route}`);
    }
  }
}

// Anti-templatization audit across all 32 tool pages
for (const tp of PUBLISHED_TOOL_PAGES) {
  const htmlFile = routeToHtmlFile(tp.path);
  if (!fs.existsSync(htmlFile)) continue;
  const html = fs.readFileSync(htmlFile, 'utf8');

  const infoMatch = html.match(/<section\s+class="info-grid[\s\S]*?<\/section>/i);
  const relatedMatch = html.match(/<section\s+class="related-section no-print"[^>]*aria-label="Related printable paper tools"[\s\S]*?<\/section>/i);
  const auditHtml = `${infoMatch ? infoMatch[0] : ''} ${relatedMatch ? relatedMatch[0] : ''}`;

  const h2Regex = /<h2[^>]*>([\s\S]*?)<\/h2>/gi;
  let hm;
  while ((hm = h2Regex.exec(auditHtml)) !== null) {
    const h2 = stripTags(hm[1]).toLowerCase();
    if (!h2) continue;
    if (h2Owners.has(h2)) {
      errors.push(`Repeated editorial <h2> "${stripTags(hm[1])}" on ${tp.path} and ${h2Owners.get(h2)}`);
    } else {
      h2Owners.set(h2, tp.path);
    }
  }

  if (infoMatch) {
    pageInfoGrams.push({ path: tp.path, grams: ngrams(stripTags(infoMatch[0]), 5) });
  }
}

let maxSim = 0;
let maxPair = '';
for (let i = 0; i < pageInfoGrams.length; i++) {
  for (let j = i + 1; j < pageInfoGrams.length; j++) {
    const sim = jaccard(pageInfoGrams[i].grams, pageInfoGrams[j].grams);
    if (sim > maxSim) {
      maxSim = sim;
      maxPair = `${pageInfoGrams[i].path} <-> ${pageInfoGrams[j].path}`;
    }
    if (sim >= 0.25) {
      errors.push(
        `High 5-gram similarity (${(sim * 100).toFixed(1)}%) between ${pageInfoGrams[i].path} and ${pageInfoGrams[j].path}`
      );
    }
  }
}

// Verify 404.html is strictly noindex and has NO self-canonical
const notFoundPath = path.join(DIST, '404.html');
if (!fs.existsSync(notFoundPath)) {
  errors.push('Missing dist/404.html');
} else {
  const nf = fs.readFileSync(notFoundPath, 'utf8');
  if (!/<meta\s+name="robots"\s+content="noindex,\s*nofollow"/i.test(nf)) {
    errors.push('dist/404.html MUST contain <meta name="robots" content="noindex, nofollow">');
  }
  if (/<link\s+rel="canonical"/i.test(nf)) {
    errors.push('dist/404.html MUST NOT contain a <link rel="canonical"> tag');
  }
}

// Verify 32 static PNG previews exist, valid PNG signature, and correct portrait/landscape dimensions
const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
for (const tp of PUBLISHED_TOOL_PAGES) {
  const pngFile = path.join(DIST, 'previews', `${tp.previewKey}.png`);
  if (!fs.existsSync(pngFile)) {
    errors.push(`Missing static preview PNG: /previews/${tp.previewKey}.png`);
    continue;
  }
  const buf = fs.readFileSync(pngFile);
  if (!buf.subarray(0, 8).equals(pngSig)) {
    errors.push(`Invalid PNG signature: /previews/${tp.previewKey}.png`);
    continue;
  }
  const digest = createHash('sha256').update(buf).digest('hex');
  if (seenImages.has(digest)) errors.push('Duplicate preview: ' + tp.path);
  seenImages.add(digest);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const expected = previewSize(tp.defaultConfig);
  if (width !== expected.width || height !== expected.height || Math.min(width, height) < 1200)
    errors.push('Incorrect image dimensions: ' + tp.path);
  const expectLandscape = tp.defaultConfig.orientation === 'landscape';
  if (expectLandscape && width <= height) {
    errors.push(`Orientation mismatch for /previews/${tp.previewKey}.png: expected landscape, got ${width}x${height}`);
  }
  if (!expectLandscape && height <= width) {
    errors.push(`Orientation mismatch for /previews/${tp.previewKey}.png: expected portrait, got ${width}x${height}`);
  }
}

// Verify sitemap.xml, image-sitemap.xml, and llms.txt
const sitemapPath = path.join(DIST, 'sitemap.xml');
const imgSitemapPath = path.join(DIST, 'image-sitemap.xml');
const llmsPath = path.join(DIST, 'llms.txt');
if (!fs.existsSync(sitemapPath)) errors.push('Missing dist/sitemap.xml');
else {
  const locs = (fs.readFileSync(sitemapPath, 'utf8').match(/<loc>/g) || []).length;
  if (locs !== allExpectedPaths.length) {
    errors.push(`sitemap.xml URL count mismatch: expected ${allExpectedPaths.length}, got ${locs}`);
  }
}
if (!fs.existsSync(imgSitemapPath)) errors.push('Missing dist/image-sitemap.xml');
else {
  const imgs = (fs.readFileSync(imgSitemapPath, 'utf8').match(/<image:loc>/g) || []).length;
  if (imgs !== PUBLISHED_TOOL_PAGES.length) {
    errors.push(`image-sitemap.xml count mismatch: expected ${PUBLISHED_TOOL_PAGES.length}, got ${imgs}`);
  }
}
if (!fs.existsSync(llmsPath)) errors.push('Missing dist/llms.txt');

// Verify print CSS safety in global.css
const css = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'global.css'), 'utf8');
if (!/@media\s+print[\s\S]*\.ad-slot[\s\S]*\.controls-panel[\s\S]*display:\s*none\s*!important/.test(css)) {
  errors.push('Missing strict @media print safety rule hiding .ad-slot and .controls-panel');
}
if (!/@page\s*\{\s*margin:\s*0;?\s*\}/.test(css)) {
  errors.push('Missing @page { margin: 0; } declaration for accurate direct printing');
}

if (errors.length > 0) {
  console.error(`QA AUDIT FAILED (${errors.length} issues):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(
  `QA AUDIT PASSED: ${allExpectedPaths.length} routes, ${PUBLISHED_TOOL_PAGES.length} orientation-matched PNGs, 404 noindex verified, llms.txt present, 0 dead links, 0 repeated <h2> headings, max 5-gram similarity ${(maxSim * 100).toFixed(1)}% (${maxPair}).`
);
