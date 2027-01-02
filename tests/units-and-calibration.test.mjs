import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import { loadTsModule } from '../scripts/_load-ts.mjs';

const units = await loadTsModule('src/lib/units.ts');
const renderer = await loadTsModule('src/lib/paper-renderer.ts');
const pdfExport = await loadTsModule('src/lib/pdf-export.ts');
const canvasDb = await loadTsModule('src/lib/canvas-db.ts');

const {
  PT_PER_INCH,
  PT_PER_MM,
  DEFAULT_PAPER_CONFIG,
  mmToPt,
  inToPt,
  getPageDimensionsPt,
  computeScaleFactor,
  computeGridMetrics,
  computeFloorPlanFit,
  encodeConfigToHash,
  decodeConfigFromHash,
} = units;

const { buildPaperScene } = renderer;
const { generatePaperPdfBytes, exportVirtualCanvasPdfBytes } = pdfExport;
const { encodeCanvasToHash, decodeCanvasFromHash } = canvasDb;

test('Production unit conversions match ISO & Imperial definitions', () => {
  assert.equal(inToPt(1), 72);
  assert.equal(inToPt(0.25), 18);
  assert.equal(PT_PER_INCH, 72);
  assert.ok(Math.abs(PT_PER_MM - 2.83464567) < 1e-6);

  const a4 = getPageDimensionsPt('a4', 'portrait');
  assert.ok(Math.abs(a4.widthPt - 210 * PT_PER_MM) < 0.01);
  assert.ok(Math.abs(a4.heightPt - 297 * PT_PER_MM) < 0.01);

  const a4Land = getPageDimensionsPt('a4', 'landscape');
  assert.equal(a4Land.widthPt, a4.heightPt);
  assert.equal(a4Land.heightPt, a4.widthPt);
  assert.ok(Math.abs(mmToPt(100) - 283.464567) < 1e-4);
});

test('Production computeScaleFactor enforces strict [0.90, 1.10] bounds', () => {
  const shrink = computeScaleFactor(100, 98);
  assert.equal(shrink.valid, true);
  assert.equal(shrink.clamped, false);
  assert.ok(Math.abs(shrink.factor - 1.020408) < 1e-5);

  assert.equal(computeScaleFactor(100, 90.91).valid, true);
  assert.equal(computeScaleFactor(100, 111.11).valid, true);

  const tooSmall = computeScaleFactor(100, 80);
  assert.equal(tooSmall.valid, false);
  assert.equal(tooSmall.clamped, true);
  assert.equal(tooSmall.factor, 1.1);

  const tooLarge = computeScaleFactor(100, 125);
  assert.equal(tooLarge.valid, false);
  assert.equal(tooLarge.clamped, true);
  assert.equal(tooLarge.factor, 0.9);

  assert.equal(computeScaleFactor(100, 0).valid, false);
  assert.equal(computeScaleFactor(100, -5).valid, false);

  // Imperial 4-inch reference bar
  const imp = computeScaleFactor(4, 3.92);
  assert.equal(imp.valid, true);
  assert.ok(Math.abs(imp.factor - 4 / 3.92) < 1e-5);
});

test('Production computeGridMetrics handles spacing, fixed count, and calibration warning', () => {
  const letterQuarter = computeGridMetrics({
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'square-grid',
    paperSize: 'letter',
    unit: 'in',
    spacingValue: 0.25,
    marginMm: 12.7,
    scaleX: 1,
    scaleY: 1,
  });
  assert.equal(letterQuarter.cols, 30);
  assert.equal(letterQuarter.rows, 40);
  assert.equal(letterQuarter.marginWarning, null);

  const fixed = computeGridMetrics({
    ...DEFAULT_PAPER_CONFIG,
    gridMode: 'count',
    fixedCols: 10,
    fixedRows: 10,
  });
  assert.equal(fixed.cols, 10);
  assert.equal(fixed.rows, 10);
  assert.equal(fixed.totalCells, 100);

  const warn = computeGridMetrics({
    ...DEFAULT_PAPER_CONFIG,
    marginMm: 2,
    scaleX: 1.1,
    scaleY: 1.1,
  });
  assert.ok(warn.marginWarning && warn.marginWarning.includes('< 4mm'));
});

test('Production non-grid patterns shrink drawing box under >1.0 calibration', () => {
  const baseScene = buildPaperScene({
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'semi-log',
    paperSize: 'letter',
    marginMm: 12.7,
    scaleX: 1,
    scaleY: 1,
  });
  const scaledScene = buildPaperScene({
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'semi-log',
    paperSize: 'letter',
    marginMm: 12.7,
    scaleX: 1.1,
    scaleY: 1.1,
  });
  const minXBase = Math.min(...baseScene.primitives.filter((p) => p.kind === 'line').map((p) => Math.min(p.x1, p.x2)));
  const minXScaled = Math.min(...scaledScene.primitives.filter((p) => p.kind === 'line').map((p) => Math.min(p.x1, p.x2)));
  assert.ok(minXScaled > minXBase, 'Expected calibrated semi-log frame to inset safely');
});

test('Production floor plan fit & grid-snapped overlap calculation', () => {
  const fits = computeFloorPlanFit(12, 8, 'm', 'a4', 'landscape', 12.7, 50, 12, 5);
  assert.equal(fits.fitsSinglePage, true);
  assert.equal(fits.drawingWidthMm, 240);
  assert.equal(fits.drawingLengthMm, 160);

  const tiled = computeFloorPlanFit(12, 8, 'm', 'a4', 'landscape', 12.7, 25, 12, 5);
  assert.equal(tiled.fitsSinglePage, false);
  assert.equal(tiled.tiledCols, 2);
  assert.equal(tiled.tiledRows, 2);
  assert.equal(tiled.totalTiles, 4);
});

test('URL Hash roundtrip preserves pattern, opacity, dot radius, and toggles', () => {
  const src = {
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'dot-grid',
    paperSize: 'a4',
    opacity: 0.65,
    dotRadiusPt: 1.4,
    showMarginRule: false,
    showBorder: true,
    tileOverlapMm: 15,
  };
  const hash = encodeConfigToHash(src);
  const decoded = decodeConfigFromHash(hash, DEFAULT_PAPER_CONFIG);
  assert.equal(decoded.pattern, 'dot-grid');
  assert.equal(decoded.paperSize, 'a4');
  assert.equal(decoded.opacity, 0.65);
  assert.equal(decoded.dotRadiusPt, 1.4);
  assert.equal(decoded.showMarginRule, false);
  assert.equal(decoded.showBorder, true);
  assert.equal(decoded.tileOverlapMm, 15);
});

test('Virtual canvas UTF-8 hash roundtrip handles Unicode names', () => {
  const doc = {
    id: 'test-1',
    name: '户型草图 — Studio Floor #1',
    updatedAt: '2026-12-30',
    cols: 32,
    rows: 20,
    showAxes: true,
    showNumbers: true,
    filledCells: { '3,4': '#1D5B9B' },
    lines: [{ x1: 0, y1: 0, x2: 5, y2: 5, color: '#B63B3B', width: 2 }],
    strokes: [],
  };
  const decoded = decodeCanvasFromHash(encodeCanvasToHash(doc));
  assert.ok(decoded);
  assert.equal(decoded.name, doc.name);
  assert.equal(decoded.cols, 32);
  assert.equal(decoded.showNumbers, true);
  assert.equal(decoded.filledCells['3,4'], '#1D5B9B');
});

test('Production PDF export produces exact-dimension vector PDFs across standard, batch, tiled, and canvas modes', async () => {
  // 1. Standard multi-page batch A4
  const batchBytes = await generatePaperPdfBytes({
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'square-grid',
    paperSize: 'a4',
    unit: 'mm',
    spacingValue: 5,
    pageCount: 5,
  });
  const batchPdf = await PDFDocument.load(batchBytes);
  assert.equal(batchPdf.getPageCount(), 5);
  const { width, height } = batchPdf.getPage(0).getSize();
  assert.ok(Math.abs(width - 210 * PT_PER_MM) < 0.05);
  assert.ok(Math.abs(height - 297 * PT_PER_MM) < 0.05);

  // 2. Phase-aligned Tiled Floor Plan PDF
  const tiledBytes = await generatePaperPdfBytes({
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'square-grid',
    paperSize: 'a4',
    orientation: 'landscape',
    unit: 'mm',
    spacingValue: 5,
    roomWidth: 12,
    roomLength: 8,
    roomUnit: 'm',
    floorScaleRatio: 25,
    tiledEnabled: true,
    tileOverlapMm: 12,
  });
  const tiledPdf = await PDFDocument.load(tiledBytes);
  assert.equal(tiledPdf.getPageCount(), 4);

  // 3. Calibration PDF exact Letter size
  const calBytes = await generatePaperPdfBytes({
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'calibration',
    paperSize: 'letter',
    scaleX: 1.08,
    scaleY: 0.94,
  });
  const calPdf = await PDFDocument.load(calBytes);
  assert.equal(calPdf.getPageCount(), 1);
  assert.equal(calPdf.getPage(0).getSize().width, 612);
  assert.equal(calPdf.getPage(0).getSize().height, 792);

  // 4. Virtual Canvas PDF (A4 landscape with numbers + printer calibration applied)
  const cvBytes = await exportVirtualCanvasPdfBytes(
    {
      cols: 36,
      rows: 24,
      showAxes: true,
      showNumbers: true,
      filledCells: { '1,1': '#1D5B9B' },
      lines: [{ x1: 2, y1: 2, x2: 10, y2: 6, color: '#B63B3B', width: 3 }],
      strokes: [{ points: [{ x: 4, y: 4 }, { x: 5, y: 6 }], color: '#1F6B4E', width: 2 }],
    },
    'a4',
    { scaleX: 1.03, scaleY: 0.98 }
  );
  const cvPdf = await PDFDocument.load(cvBytes);
  assert.equal(cvPdf.getPageCount(), 1);
  const cvSize = cvPdf.getPage(0).getSize();
  assert.ok(Math.abs(cvSize.width - 297 * PT_PER_MM) < 0.05);
  assert.ok(Math.abs(cvSize.height - 210 * PT_PER_MM) < 0.05);
});

test('Staff, guitar tab, multiplication grid, and square grid honor custom ink color and line width hierarchy', () => {
  const customColor = '#B63B3B';
  for (const pat of ['staff', 'guitar-tab', 'multiplication-grid']) {
    const sc = buildPaperScene({
      ...DEFAULT_PAPER_CONFIG,
      pattern: pat,
      lineColor: customColor,
      lineWidthPt: 1.25,
    });
    const lines = sc.primitives.filter((p) => p.kind === 'line');
    assert.ok(
      lines.some((l) => l.color === customColor && Math.abs(l.widthPt - 1.25) < 1e-6),
      `Expected ${pat} to render custom color & lineWidthPt`
    );
  }

  const sq = buildPaperScene({
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'square-grid',
    lineWidthPt: 1.8,
    majorLineWidthPt: 0.9,
    majorEvery: 4,
  });
  const sqLines = sq.primitives.filter((p) => p.kind === 'line');
  const minor = sqLines.find((l) => l.color === DEFAULT_PAPER_CONFIG.lineColor);
  const major = sqLines.find((l) => l.color === DEFAULT_PAPER_CONFIG.majorLineColor);
  assert.ok(minor && major && major.widthPt > minor.widthPt, 'Expected major lines to stay thicker than minor lines');
});

test('Hexagonal edge deduplication, 0.4pt dot radius, coordinate axis hierarchy, and asymmetric polar ellipse PDF', async () => {
  // 1. Hexagonal shared edges must never be drawn twice
  const hexScene = buildPaperScene({
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'hexagonal',
    paperSize: 'letter',
    unit: 'in',
    spacingValue: 0.5,
  });
  const hexLines = hexScene.primitives.filter((p) => p.kind === 'line');
  const keys = new Set();
  for (const l of hexLines) {
    const a = `${l.x1.toFixed(1)},${l.y1.toFixed(1)}`;
    const b = `${l.x2.toFixed(1)},${l.y2.toFixed(1)}`;
    const k = a < b ? `${a}|${b}` : `${b}|${a}`;
    assert.equal(keys.has(k), false, `Duplicate hexagonal edge detected: ${k}`);
    keys.add(k);
  }
  assert.ok(hexLines.length > 20);

  // 2. Dot-grid respects 0.4pt minimum radius
  const dotScene = buildPaperScene({
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'dot-grid',
    dotRadiusPt: 0.4,
  });
  const firstDot = dotScene.primitives.find((p) => p.kind === 'circle');
  assert.ok(firstDot && Math.abs(firstDot.r - 0.4) < 1e-6);

  // 3. Coordinate plane axes remain thicker than grid lines even at 1.8pt minor width
  const coordScene = buildPaperScene({
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'coordinate-plane',
    lineWidthPt: 1.8,
  });
  const coordLines = coordScene.primitives.filter((p) => p.kind === 'line');
  const axisLine = coordLines.find((l) => l.color === '#0F172A');
  const gridLine = coordLines.find((l) => l.color === DEFAULT_PAPER_CONFIG.lineColor);
  assert.ok(axisLine && gridLine && axisLine.widthPt > gridLine.widthPt);

  // 4. Polar PDF with asymmetric X/Y calibration exports cleanly via drawEllipse
  const polarBytes = await generatePaperPdfBytes({
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'polar',
    paperSize: 'letter',
    scaleX: 1.0,
    scaleY: 1.05,
  });
  const polarPdf = await PDFDocument.load(polarBytes);
  assert.equal(polarPdf.getPageCount(), 1);
});

test('Calibration sheet fits strictly within A5 bounds without clipping', () => {
  const sc = buildPaperScene({
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'calibration',
    paperSize: 'a5',
    orientation: 'portrait',
    marginMm: 12.7,
  });
  const marginPt = mmToPt(12.7);
  for (const prim of sc.primitives) {
    if (prim.kind === 'line') {
      assert.ok(prim.x1 >= marginPt - 0.5 && prim.x1 <= sc.widthPt - marginPt + 0.5, `x1 out of A5 bounds: ${prim.x1}`);
      assert.ok(prim.x2 >= marginPt - 0.5 && prim.x2 <= sc.widthPt - marginPt + 0.5, `x2 out of A5 bounds: ${prim.x2}`);
      assert.ok(prim.y1 >= marginPt - 0.5 && prim.y1 <= sc.heightPt - marginPt + 0.5, `y1 out of A5 bounds: ${prim.y1}`);
      assert.ok(prim.y2 >= marginPt - 0.5 && prim.y2 <= sc.heightPt - marginPt + 0.5, `y2 out of A5 bounds: ${prim.y2}`);
    } else if (prim.kind === 'text') {
      assert.ok(prim.x >= marginPt - 0.5 && prim.x <= sc.widthPt - marginPt + 0.5, `text x out of A5 bounds: ${prim.text}`);
      assert.ok(prim.y >= marginPt - 0.5 && prim.y <= sc.heightPt - marginPt + 0.5, `text y out of A5 bounds: ${prim.text}`);
    }
  }
});

test('Dot-grid caps extreme A3 1mm density to prevent DOM freeze while keeping standard 5mm exact', () => {
  const extreme = buildPaperScene({
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'dot-grid',
    paperSize: 'a3',
    unit: 'mm',
    spacingValue: 1,
    marginMm: 10,
  });
  const extremeDots = extreme.primitives.filter((p) => p.kind === 'circle').length;
  assert.ok(extremeDots <= 16000, `Expected extreme dot-grid to cap <= 16000 dots, got ${extremeDots}`);
  assert.ok(extreme.summaryText.includes('density capped'));

  const normal = buildPaperScene({
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'dot-grid',
    paperSize: 'a4',
    unit: 'mm',
    spacingValue: 5,
    marginMm: 12.7,
  });
  const normalDots = normal.primitives.filter((p) => p.kind === 'circle').length;
  assert.equal(normalDots, 37 * 55);
  assert.equal(normal.summaryText.includes('density capped'), false);
});

test('Calibrated tiled floor plan sheet count matches exported PDF page count & majorLineWidthPt restores from hash', async () => {
  const cfg = {
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'square-grid',
    paperSize: 'a4',
    orientation: 'landscape',
    unit: 'mm',
    spacingValue: 5,
    roomWidth: 12,
    roomLength: 8,
    roomUnit: 'm',
    floorScaleRatio: 25,
    tiledEnabled: true,
    tileOverlapMm: 12,
    scaleX: 1.09,
    scaleY: 1.09,
  };
  const fit = computeFloorPlanFit(
    cfg.roomWidth,
    cfg.roomLength,
    cfg.roomUnit,
    cfg.paperSize,
    cfg.orientation,
    Math.max(10, cfg.marginMm),
    cfg.floorScaleRatio,
    cfg.tileOverlapMm,
    5,
    cfg.scaleX,
    cfg.scaleY
  );
  const bytes = await generatePaperPdfBytes(cfg);
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), fit.totalTiles);

  const restored = decodeConfigFromHash(encodeConfigToHash({ ...DEFAULT_PAPER_CONFIG, lineWidthPt: 2.0 }), DEFAULT_PAPER_CONFIG);
  assert.ok(restored.majorLineWidthPt > restored.lineWidthPt);
});

test('Staff & guitar tab summaryText reports actual rendered count and canvas hash rounds stroke coordinates', () => {
  const grand = buildPaperScene({
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'staff',
    staffType: 'grand',
    staffCount: 14,
    paperSize: 'letter',
    orientation: 'portrait',
  });
  // Each grand staff draws 10 horizontal staff lines + 2 vertical barlines = 12 lines
  const renderedGrand = grand.primitives.filter((p) => p.kind === 'line').length / 12;
  assert.ok(renderedGrand < 14, 'Expected Letter portrait to fit fewer than 14 grand staves');
  assert.equal(grand.summaryText, `${renderedGrand} Blank Grand Staff Systems`);

  const tabA5 = buildPaperScene({
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'guitar-tab',
    staffCount: 12,
    paperSize: 'a5',
    orientation: 'landscape',
  });
  // Each tab system draws 6 string lines + 3 vertical bars = 9 lines
  const renderedTab = tabA5.primitives.filter((p) => p.kind === 'line').length / 9;
  assert.ok(renderedTab < 12);
  assert.equal(tabA5.summaryText, `${renderedTab} Blank 6-String Guitar Tab Staves`);

  const canvasDoc = {
    id: 'round-test',
    name: 'Compact Stroke',
    updatedAt: '2026-12-30',
    cols: 36,
    rows: 24,
    showAxes: true,
    showNumbers: true,
    filledCells: {},
    lines: [],
    strokes: [{ color: '#1D5B9B', width: 2, points: [{ x: 3.14159265, y: 2.71828182 }, { x: 4.99999, y: 1.0049 }] }],
  };
  const decoded = decodeCanvasFromHash(encodeCanvasToHash(canvasDoc));
  assert.ok(decoded);
  assert.deepEqual(decoded.strokes[0].points, [{ x: 3.14, y: 2.72 }, { x: 5, y: 1 }]);
});

test('Engineering pad honors exact Fixed Rows x Cols & calibration bounds, and blueprint page numbers use light ink', () => {
  const eng10 = buildPaperScene({
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'square-grid',
    engineeringStyle: true,
    gridMode: 'count',
    fixedCols: 10,
    fixedRows: 10,
    paperSize: 'letter',
    scaleX: 1.08,
    scaleY: 1.08,
  });
  assert.ok(eng10.summaryText.startsWith('10 × 10 grid'), `Got: ${eng10.summaryText}`);
  const cy = eng10.usableCenterYPt;
  const maxScaledY = Math.max(
    ...eng10.primitives
      .filter((p) => p.kind === 'line')
      .map((l) => Math.max(cy + (l.y1 - cy) * 1.08, cy + (l.y2 - cy) * 1.08))
  );
  assert.ok(maxScaledY <= eng10.heightPt - mmToPt(12.7) + 0.5, `Engineering grid overflowed bottom: ${maxScaledY}`);

  const eng50 = buildPaperScene({
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'square-grid',
    engineeringStyle: true,
    gridMode: 'count',
    fixedCols: 10,
    fixedRows: 50,
    paperSize: 'letter',
  });
  assert.ok(eng50.summaryText.startsWith('10 × 50 grid'), `Got: ${eng50.summaryText}`);

  const bp = buildPaperScene({
    ...DEFAULT_PAPER_CONFIG,
    pattern: 'square-grid',
    blueprintStyle: true,
    backgroundColor: '#1B4B82',
    showPageNumbers: true,
  });
  const pageNumText = bp.primitives.find((p) => p.kind === 'text' && p.text === '1');
  assert.ok(pageNumText && pageNumText.color === '#D8ECFF');
});

test('Room geometry, optional outline and physical spacing reflect the requested scale', () => {
  const c = {...DEFAULT_PAPER_CONFIG, orientation:'landscape', roomUnit:'ft', roomWidth:30,
    roomLength:20, floorScaleRatio:48, showRoom:true, spacingValue:0.5, unit:'in'};
  const room = cfg => buildPaperScene(cfg).primitives.find(p => p.kind === 'rect' && p.stroke === '#B63B3B');
  assert.equal(room(c).w, 540);
  assert.equal(room({...c, floorScaleRatio:96}).w, 270);
  assert.equal(room({...c, showRoom:false}), undefined);
  assert.match(units.planLayout(c).gridSquareRealLabel, /0.5 in square = 2 ft/);
  assert.equal(decodeConfigFromHash(encodeConfigToHash({...c, showRoom:false}),c).showRoom,false);
});

test('Excessive tiled exports fail before page allocation, without bogus scale recommendations', async () => {
  const c = {...DEFAULT_PAPER_CONFIG, roomUnit:'m',roomWidth:500,roomLength:500,
    floorScaleRatio:20, tiledEnabled:true, unit:'mm', spacingValue:5};
  assert.equal(units.planLayout(c).recommendedScale,null);
  assert.ok(units.planLayout(c).totalTiles > 200);
  await assert.rejects(generatePaperPdfBytes(c), /200/);
  await assert.rejects(generatePaperPdfBytes({...c, tiledEnabled:false, pageCount:201}), /200/);
});

test('Tiling keeps 1 mm and fixed-count grid pitch and honors cancellation', async () => {
  const c = {...DEFAULT_PAPER_CONFIG, orientation:'landscape',roomUnit:'m',roomWidth:19,
    roomLength:9,floorScaleRatio:50, tiledEnabled:true, unit:'mm',spacingValue:1};
  assert.equal(units.planLayout(c).cellPt,mmToPt(1));
  const fixed = {...c,gridMode:'count',fixedCols:30,fixedRows:20};
  assert.equal(units.planLayout(fixed).cellPt, computeGridMetrics(fixed).cellPt);
  const pdf = await PDFDocument.load(await generatePaperPdfBytes(c));
  assert.equal(pdf.getPageCount(),units.planLayout(c).totalTiles);
  await assert.rejects(generatePaperPdfBytes(c, async n => { if(n===2) throw Error('Cancelled'); }), /Cancelled/);
});

test('Storage failure propagates to the canvas UI', async () => {
  await assert.rejects(canvasDb.saveCanvasProject(canvasDb.createBlankCanvasProject()), /IndexedDB/);
  await assert.rejects(canvasDb.deleteCanvasProject('test'), /IndexedDB/);
});

test('480 grid capacities match independent integer micrometre calculations', () => {
  let cases = 0;
  for (const [paperSize, p] of Object.entries(units.PAPER_SIZES))
    for (const orientation of ['portrait','landscape'])
      for (const marginMm of [5,10,12.7,15,20])
        for (const [unit, spacingValue] of [['mm',2],['mm',5],['mm',10],['in',.25],['in',.125],['in',.1],['in',.5],['in',1]]) {
          const c = {...DEFAULT_PAPER_CONFIG, paperSize, orientation, marginMm, unit, spacingValue};
          const m = computeGridMetrics(c);
          const pitch = Math.round(spacingValue * (unit === 'in' ? 25400 : 1000));
          const expected = [p.widthMm,p.heightMm].map(v => Math.floor(Math.round((v-2*marginMm)*1000)/pitch));
          if (orientation === 'landscape') expected.reverse();
          assert.deepEqual([m.cols,m.rows], expected, JSON.stringify(c));
          cases++;
        }
  assert.equal(cases,480);
  const c = {...DEFAULT_PAPER_CONFIG, paperSize:'a4', unit:'mm', marginMm:10, spacingValue:5.0000001};
  assert.equal(computeGridMetrics(c).cols,37);
});

test('converted minimum pitch and room bounds survive share links', () => {
  for (const [roomUnit,roomWidth] of [['m',0.3048],['ft',500/0.3048]]) {
    const c = {...DEFAULT_PAPER_CONFIG, roomUnit, roomWidth, unit:'in', spacingValue:1/25.4};
    const restored = decodeConfigFromHash(encodeConfigToHash(c), DEFAULT_PAPER_CONFIG);
    assert.equal(restored.roomWidth, roomWidth);
    assert.ok(Math.abs(computeGridMetrics(restored).cellMm-1)<1e-10);
  }
});
