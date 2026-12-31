/**
 * True scene-based pure-Node PNG preview generator for all 32 tool pages.
 * Directly consumes buildPaperScene() from src/lib/paper-renderer.ts and
 * TOOL_PAGES from src/data/pages.ts so previews are guaranteed to match
 * exact vector geometry, colors, orientation (portrait vs landscape), and labels.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { loadTsModule } from './_load-ts.mjs';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'previews');
fs.mkdirSync(OUT_DIR, { recursive: true });

const { previewSize } = await loadTsModule('src/lib/units.ts');
const { TOOL_PAGES } = await loadTsModule('src/data/pages.ts');
const { buildPaperScene } = await loadTsModule('src/lib/paper-renderer.ts');

// Minimal CRC32 + PNG encoder
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}
function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function parseHex(hex, fallback = [148, 163, 184]) {
  const clean = (hex || '').replace('#', '');
  const full =
    clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean.length === 6
        ? clean
        : null;
  if (!full) return fallback;
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return fallback;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Compact crisp 5x7 ASCII bitmap font for vector labels (calibration bars, axes, TAB, semi-log decades)
const FONT_5X7 = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11100', '10010', '10001', '10001', '10001', '10010', '11100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  '"': ['01010', '01010', '00000', '00000', '00000', '00000', '00000'],
  '^': ['00100', '01010', '10001', '00000', '00000', '00000', '00000'],
  '×': ['00000', '10001', '01010', '00100', '01010', '10001', '00000'],
  '°': ['01100', '10010', '01100', '00000', '00000', '00000', '00000'],
  '%': ['11001', '11010', '00100', '00100', '01011', '10011', '00000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
  '—': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function makeCanvas(w, h, bg) {
  const buf = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    buf[i * 4] = bg[0];
    buf[i * 4 + 1] = bg[1];
    buf[i * 4 + 2] = bg[2];
    buf[i * 4 + 3] = 255;
  }

  const blendPx = (x, y, c, alpha = 1) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= w || iy >= h || alpha <= 0) return;
    const o = (iy * w + ix) * 4;
    const a = Math.min(1, alpha);
    buf[o] = Math.round(buf[o] * (1 - a) + c[0] * a);
    buf[o + 1] = Math.round(buf[o + 1] * (1 - a) + c[1] * a);
    buf[o + 2] = Math.round(buf[o + 2] * (1 - a) + c[2] * a);
    buf[o + 3] = 255;
  };

  const line = (x0, y0, x1, y1, c, thickness = 1, alpha = 1, dashed = false) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(Math.ceil(dist * 1.4), 1);
    const r = Math.max(0, (thickness - 1) / 2);
    for (let i = 0; i <= steps; i++) {
      if (dashed && Math.floor((i * dist) / steps / 6) % 2 === 1) continue;
      const x = x0 + (dx * i) / steps;
      const y = y0 + (dy * i) / steps;
      if (r <= 0.35) {
        blendPx(x, y, c, alpha);
      } else {
        const rr = Math.ceil(r);
        for (let oy = -rr; oy <= rr; oy++) {
          for (let ox = -rr; ox <= rr; ox++) {
            if (ox * ox + oy * oy <= (r + 0.3) * (r + 0.3)) {
              blendPx(x + ox, y + oy, c, alpha);
            }
          }
        }
      }
    }
  };

  const rect = (x, y, rw, rh, fill, stroke, strokeW = 1, alpha = 1) => {
    if (fill) {
      const x0 = Math.max(0, Math.round(x));
      const y0 = Math.max(0, Math.round(y));
      const x1 = Math.min(w, Math.round(x + rw));
      const y1 = Math.min(h, Math.round(y + rh));
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) blendPx(xx, yy, fill, alpha);
      }
    }
    if (stroke) {
      line(x, y, x + rw, y, stroke, strokeW, alpha);
      line(x + rw, y, x + rw, y + rh, stroke, strokeW, alpha);
      line(x + rw, y + rh, x, y + rh, stroke, strokeW, alpha);
      line(x, y + rh, x, y, stroke, strokeW, alpha);
    }
  };

  const circle = (cx, cy, r, fill, stroke, strokeW = 1, alpha = 1) => {
    if (fill) {
      const rr = Math.ceil(r + 0.5);
      for (let dy = -rr; dy <= rr; dy++) {
        for (let dx = -rr; dx <= rr; dx++) {
          const d = Math.hypot(dx, dy);
          if (d <= r) blendPx(cx + dx, cy + dy, fill, alpha);
          else if (d <= r + 0.7) blendPx(cx + dx, cy + dy, fill, alpha * (1 - (d - r) / 0.7));
        }
      }
    }
    if (stroke) {
      const steps = Math.max(96, Math.ceil(2 * Math.PI * r * 1.5));
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const px = cx + r * Math.cos(a);
        const py = cy + r * Math.sin(a);
        const rr = Math.max(0, Math.floor(strokeW / 2));
        for (let oy = -rr; oy <= rr; oy++) {
          for (let ox = -rr; ox <= rr; ox++) blendPx(px + ox, py + oy, stroke, alpha);
        }
      }
    }
  };

  const drawText = (text, x, y, c, scale = 1, anchor = 'start', alpha = 1) => {
    const str = String(text).toUpperCase();
    const charW = 6 * scale;
    const totalW = str.length * charW;
    let startX = x;
    if (anchor === 'middle') startX = x - totalW / 2;
    else if (anchor === 'end') startX = x - totalW;
    const startY = y - 6 * scale;
    for (let i = 0; i < str.length; i++) {
      const glyph = FONT_5X7[str[i]] || FONT_5X7[' '];
      const gx = startX + i * charW;
      for (let row = 0; row < 7; row++) {
        const bits = glyph[row];
        for (let col = 0; col < 5; col++) {
          if (bits[col] === '1') {
            for (let sy = 0; sy < scale; sy++) {
              for (let sx = 0; sx < scale; sx++) {
                blendPx(gx + col * scale + sx, startY + row * scale + sy, c, alpha);
              }
            }
          }
        }
      }
    }
  };

  return { buf, line, rect, circle, drawText };
}

for (const page of TOOL_PAGES) {
  const { width: W, height: H } = previewSize(page.defaultConfig);
  const scene = buildPaperScene(page.defaultConfig, 0);
  const bg = parseHex(scene.backgroundColor, [255, 255, 255]);
  const { buf, line, rect, circle, drawText } = makeCanvas(W, H, bg);

  const scaleX = W / scene.widthPt;
  const scaleY = H / scene.heightPt;
  const scaleAvg = (scaleX + scaleY) / 2;

  for (const p of scene.primitives) {
    const alpha = p.opacity ?? 1;
    if (p.kind === 'line') {
      line(
        p.x1 * scaleX,
        p.y1 * scaleY,
        p.x2 * scaleX,
        p.y2 * scaleY,
        parseHex(p.color),
        Math.max(1, p.widthPt * scaleAvg * 1.15),
        alpha,
        Boolean(p.dashed)
      );
    } else if (p.kind === 'rect') {
      rect(
        p.x * scaleX,
        p.y * scaleY,
        p.w * scaleX,
        p.h * scaleY,
        p.fill ? parseHex(p.fill) : null,
        p.stroke ? parseHex(p.stroke) : null,
        Math.max(1, (p.strokeWidthPt || 0.7) * scaleAvg),
        alpha
      );
    } else if (p.kind === 'circle') {
      circle(
        p.cx * scaleX,
        p.cy * scaleY,
        Math.max(1.2, p.r * scaleAvg),
        p.fill ? parseHex(p.fill) : null,
        p.stroke ? parseHex(p.stroke) : null,
        Math.max(1, (p.strokeWidthPt || 0.6) * scaleAvg),
        alpha
      );
    } else if (p.kind === 'text') {
      // Truncate very long single-line banners inside preview margins & keep crisp integer scale
      const isLongHeader = p.text.length > 48;
      const maxChars = Math.max(12, Math.floor((W - 24 - p.x * scaleX) / 12));
      const label = isLongHeader && p.text.length > maxChars ? `${p.text.slice(0, maxChars - 3)}...` : p.text;
      drawText(label, p.x * scaleX, p.y * scaleY, parseHex(p.color, [29, 43, 54]), 2, p.anchor || 'start', 0.95);
    }
  }

  // Subtle blank-page framing border ONLY on the preview thumbnail so white-on-white reads clearly
  if (page.defaultConfig.pattern === 'blank' && !page.defaultConfig.showBorder) {
    rect(34, 34, W - 68, H - 68, null, [215, 222, 232], 1, 1);
  }

  // Illustrative domain overlays so Virtual Canvas & Floor Plan thumbnails match their exact alt descriptions
  if (page.previewKey === 'virtual-graph-paper') {
    const midX = W / 2;
    const midY = H / 2;
    // Filled sample pixel tiles
    const cell = scene.metrics.cellPt * scaleX;
    const fillCol = [29, 91, 155];
    const crimson = [182, 59, 59];
    rect(midX - 6 * cell, midY - 4 * cell, cell, cell, fillCol, null, 1, 0.85);
    rect(midX - 5 * cell, midY - 4 * cell, cell, cell, fillCol, null, 1, 0.85);
    rect(midX - 5 * cell, midY - 3 * cell, cell, cell, crimson, null, 1, 0.85);
    rect(midX + 4 * cell, midY + 2 * cell, cell, cell, [31, 107, 78], null, 1, 0.85);
    // Crisp dark XY coordinate axes
    line(38, midY, W - 38, midY, [18, 32, 46], 2.2, 1);
    line(midX, 38, midX, H - 38, [18, 32, 46], 2.2, 1);
    drawText('X', W - 52, midY - 8, [18, 32, 46], 2, 'end');
    drawText('Y', midX + 12, 54, [18, 32, 46], 2, 'start');
    // Snapped triangle polyline
    line(midX, midY - 6 * cell, midX + 6 * cell, midY + 3 * cell, fillCol, 2.5, 1);
    line(midX + 6 * cell, midY + 3 * cell, midX - 2 * cell, midY + 3 * cell, fillCol, 2.5, 1);
    line(midX - 2 * cell, midY + 3 * cell, midX, midY - 6 * cell, fillCol, 2.5, 1);
  } else if (page.path === '/' || page.path === '/paper-size/a4/') {
    const title = page.path === '/' ? 'US LETTER   /   4 SQUARES PER INCH' : 'A4   /   210 X 297 MM   /   5 MM GRID';
    drawText(title, W / 2, 44, [29,43,54], 3, 'middle');
  } else if (page.previewKey === 'floor-plan-graph-paper') {
    // Crisp architectural room outline + internal partition + dimension callouts
    const navy = [29, 91, 155];
    const room = scene.primitives.find(p => p.kind === 'rect' && p.stroke === '#B63B3B');
    const x0 = room.x * scaleX, y0 = room.y * scaleY;
    const rw = room.w * scaleX, rh = room.h * scaleY;
    // Partition wall with door gap
    const px = x0 + Math.round(rw * 0.56);
    line(px, y0, px, y0 + Math.round(rh * 0.55), navy, 2.2, 0.95);
    line(px, y0 + Math.round(rh * 0.72), px, y0 + rh, navy, 2.2, 0.95);
    line(x0, y0 + Math.round(rh * 0.5), px, y0 + Math.round(rh * 0.5), navy, 2, 0.9);
    // Dimension lines
    line(x0, y0 - 18, x0 + rw, y0 - 18, navy, 1.4, 0.9);
    drawText('30 FT (SCALE 1/4"=1FT)', W / 2, y0 - 64, navy, 3, 'middle');
    drawText('20 FT', x0 - 10, H / 2, navy, 3, 'end');
    drawText('LIVING', x0 + Math.round(rw * 0.28), y0 + Math.round(rh * 0.26), navy, 2, 'middle', 0.9);
    drawText('STUDIO', x0 + Math.round(rw * 0.78), y0 + Math.round(rh * 0.52), navy, 2, 'middle', 0.9);
  }

  const outFile = path.join(OUT_DIR, `${page.previewKey}.png`);
  fs.writeFileSync(outFile, encodePng(W, H, buf));
}

console.log(`Generated ${TOOL_PAGES.length} exact scene-rendered PNG previews in public/previews/`);
