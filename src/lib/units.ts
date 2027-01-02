export const PT_PER_INCH = 72;
export const PT_PER_MM = 72 / 25.4; // 2.834645669291339
export const MM_PER_INCH = 25.4;

export const CALIBRATION_MIN_FACTOR = 0.9;
export const CALIBRATION_MAX_FACTOR = 1.1;

export type Unit = 'mm' | 'in';
export type PaperSizeId = 'letter' | 'a4' | 'a3' | 'legal' | 'tabloid' | 'a5';
export type Orientation = 'portrait' | 'landscape';
export type GridMode = 'spacing' | 'count';

export type PaperPattern =
  | 'square-grid'
  | 'blank'
  | 'lined'
  | 'cornell'
  | 'isometric'
  | 'polar'
  | 'dot-grid'
  | 'hexagonal'
  | 'semi-log'
  | 'coordinate-plane'
  | 'multiplication-grid'
  | 'staff'
  | 'guitar-tab'
  | 'calibration';

export interface PaperSizeSpec {
  id: PaperSizeId;
  label: string;
  shortLabel: string;
  widthMm: number;
  heightMm: number;
  widthPt: number;
  heightPt: number;
  system: 'imperial' | 'metric';
}

export const PAPER_SIZES: Record<PaperSizeId, PaperSizeSpec> = {
  letter: {
    id: 'letter',
    label: 'US Letter (8.5 × 11 in)',
    shortLabel: 'US Letter',
    widthMm: 215.9,
    heightMm: 279.4,
    widthPt: 8.5 * PT_PER_INCH,
    heightPt: 11 * PT_PER_INCH,
    system: 'imperial',
  },
  a4: {
    id: 'a4',
    label: 'A4 (210 × 297 mm)',
    shortLabel: 'A4',
    widthMm: 210,
    heightMm: 297,
    widthPt: 210 * PT_PER_MM,
    heightPt: 297 * PT_PER_MM,
    system: 'metric',
  },
  a3: {
    id: 'a3',
    label: 'A3 (297 × 420 mm)',
    shortLabel: 'A3',
    widthMm: 297,
    heightMm: 420,
    widthPt: 297 * PT_PER_MM,
    heightPt: 420 * PT_PER_MM,
    system: 'metric',
  },
  tabloid: {
    id: 'tabloid',
    label: 'Tabloid / Ledger (11 × 17 in)',
    shortLabel: '11×17',
    widthMm: 279.4,
    heightMm: 431.8,
    widthPt: 11 * PT_PER_INCH,
    heightPt: 17 * PT_PER_INCH,
    system: 'imperial',
  },
  legal: {
    id: 'legal',
    label: 'US Legal (8.5 × 14 in)',
    shortLabel: 'Legal',
    widthMm: 215.9,
    heightMm: 355.6,
    widthPt: 8.5 * PT_PER_INCH,
    heightPt: 14 * PT_PER_INCH,
    system: 'imperial',
  },
  a5: {
    id: 'a5',
    label: 'A5 (148 × 210 mm)',
    shortLabel: 'A5',
    widthMm: 148,
    heightMm: 210,
    widthPt: 148 * PT_PER_MM,
    heightPt: 210 * PT_PER_MM,
    system: 'metric',
  },
};

export interface PaperConfig {
  pattern: PaperPattern;
  paperSize: PaperSizeId;
  orientation: Orientation;
  unit: Unit;
  marginMm: number;
  bindingMarginMm: number;
  mirrorMargins: boolean;
  pageCount: number;
  showPageNumbers: boolean;
  // Grid spacing & count
  gridMode: GridMode;
  spacingValue: number; // in `unit` (mm or in)
  fixedCols: number;
  fixedRows: number;
  majorEvery: number; // 0 = none, e.g. 4, 5, 10
  // Styling
  lineColor: string;
  majorLineColor: string;
  backgroundColor: string;
  lineWidthPt: number;
  majorLineWidthPt: number;
  opacity: number;
  // Pattern-specific options
  showMarginRule: boolean; // lined paper red margin
  marginRuleColor: string;
  dotRadiusPt: number;
  hexOrientation: 'flat' | 'pointy';
  logCycles: number; // 1..6 for semi-log
  polarAngleStep: 15 | 30;
  polarShowLabels: boolean;
  coordQuadrants: 1 | 4;
  coordShowNumbers: boolean;
  coordPerPage: 1 | 4;
  multSize: 10 | 12;
  staffType: 'standard' | 'grand';
  staffCount: number;
  engineeringStyle: boolean;
  blueprintStyle: boolean;
  showBorder: boolean;
  // Calibration (applied on PDF export & metric recalculation)
  scaleX: number; // [0.90, 1.10]
  scaleY: number; // [0.90, 1.10]
  // Floor plan & tiled print
  showRoom?: boolean;
  roomWidth: number;
  roomLength: number;
  roomUnit: 'm' | 'ft';
  floorScaleRatio: number; // e.g. 50 for 1:50, 48 for 1/4"=1ft
  tiledEnabled: boolean;
  tileOverlapMm: number;
}

export const DEFAULT_PAPER_CONFIG: PaperConfig = {
  pattern: 'square-grid',
  paperSize: 'letter',
  orientation: 'portrait',
  unit: 'in',
  marginMm: 12.7,
  bindingMarginMm: 0,
  mirrorMargins: false,
  pageCount: 1,
  showPageNumbers: false,
  gridMode: 'spacing',
  spacingValue: 0.25,
  fixedCols: 20,
  fixedRows: 20,
  majorEvery: 4,
  lineColor: '#94A3B8',
  majorLineColor: '#475569',
  backgroundColor: '#FFFFFF',
  lineWidthPt: 0.45,
  majorLineWidthPt: 0.9,
  opacity: 0.85,
  showMarginRule: true,
  marginRuleColor: '#E11D48',
  dotRadiusPt: 1.0,
  hexOrientation: 'flat',
  logCycles: 3,
  polarAngleStep: 15,
  polarShowLabels: true,
  coordQuadrants: 4,
  coordShowNumbers: true,
  coordPerPage: 1,
  multSize: 12,
  staffType: 'standard',
  staffCount: 10,
  engineeringStyle: false,
  blueprintStyle: false,
  showBorder: false,
  scaleX: 1,
  scaleY: 1,
  roomWidth: 10,
  roomLength: 8,
  roomUnit: 'm',
  floorScaleRatio: 50,
  tiledEnabled: false,
  tileOverlapMm: 12,
};

export function mmToPt(mm: number): number {
  return mm * PT_PER_MM;
}

export function inToPt(inches: number): number {
  return inches * PT_PER_INCH;
}

export function ptToMm(pt: number): number {
  return pt / PT_PER_MM;
}

export function ptToIn(pt: number): number {
  return pt / PT_PER_INCH;
}

export function valueToPt(value: number, unit: Unit): number {
  return unit === 'in' ? inToPt(value) : mmToPt(value);
}

export function getPageDimensionsPt(paperSize: PaperSizeId, orientation: Orientation): {
  widthPt: number;
  heightPt: number;
  widthMm: number;
  heightMm: number;
} {
  const spec = PAPER_SIZES[paperSize] || PAPER_SIZES.letter;
  if (orientation === 'landscape') {
    return {
      widthPt: spec.heightPt,
      heightPt: spec.widthPt,
      widthMm: spec.heightMm,
      heightMm: spec.widthMm,
    };
  }
  return {
    widthPt: spec.widthPt,
    heightPt: spec.heightPt,
    widthMm: spec.widthMm,
    heightMm: spec.heightMm,
  };
}

export interface CalibrationResult {
  factor: number;
  percent: number;
  valid: boolean;
  clamped: boolean;
  minMeasured: number;
  maxMeasured: number;
  errorMessage?: string;
}

/**
 * Strictly validates printer scale calibration per V1.2 specification:
 * scaleFactor = target / measured, bounded to [0.90, 1.10].
 * For target = 100mm, valid measured range is [90.9091mm, 111.1111mm] (90.91mm–111.11mm).
 */
export function computeScaleFactor(target: number, measured: number): CalibrationResult {
  const minMeasured = target / CALIBRATION_MAX_FACTOR;
  const maxMeasured = target / CALIBRATION_MIN_FACTOR;

  if (!Number.isFinite(target) || target <= 0 || !Number.isFinite(measured) || measured <= 0) {
    return {
      factor: 1,
      percent: 100,
      valid: false,
      clamped: false,
      minMeasured,
      maxMeasured,
      errorMessage: 'Enter a positive measured length.',
    };
  }

  const raw = target / measured;
  const outOfRange = raw < CALIBRATION_MIN_FACTOR || raw > CALIBRATION_MAX_FACTOR;
  const factor = Math.min(CALIBRATION_MAX_FACTOR, Math.max(CALIBRATION_MIN_FACTOR, raw));

  return {
    factor: Number(factor.toFixed(6)),
    percent: Number((factor * 100).toFixed(2)),
    valid: !outOfRange,
    clamped: outOfRange,
    minMeasured: Number(minMeasured.toFixed(2)),
    maxMeasured: Number(maxMeasured.toFixed(2)),
    errorMessage: outOfRange
      ? `Measured value must be between ${minMeasured.toFixed(2)} and ${maxMeasured.toFixed(2)} (compensation bounded to 90%–110%).`
      : undefined,
  };
}

export function clampScaleFactor(factor: number): number {
  if (!Number.isFinite(factor)) return 1;
  return Math.min(CALIBRATION_MAX_FACTOR, Math.max(CALIBRATION_MIN_FACTOR, factor));
}

export interface GridMetrics {
  pageWidthPt: number;
  pageHeightPt: number;
  usableWidthPt: number;
  usableHeightPt: number;
  cellPt: number;
  cellMm: number;
  cellIn: number;
  cols: number;
  rows: number;
  totalCells: number;
  gridWidthPt: number;
  gridHeightPt: number;
  offsetXPt: number;
  offsetYPt: number;
  marginWarning: string | null;
}

// Only snap values within floating-point noise of the next whole cell.
function wholeCells(span: number, pitch: number) {
  const count = span / pitch;
  return Math.max(1, Math.floor(count + 32 * Number.EPSILON * Math.max(1, count)));
}

export function roomLimits(unit: 'm' | 'ft') {
  return unit === 'm' ? [0.3048, 500] : [1, 500 / 0.3048];
}

export function computeGridMetrics(config: PaperConfig, pageIndex = 0): GridMetrics {
  const { widthPt: pageWidthPt, heightPt: pageHeightPt } = getPageDimensionsPt(
    config.paperSize,
    config.orientation
  );

  const scaleX = clampScaleFactor(config.scaleX);
  const scaleY = clampScaleFactor(config.scaleY);

  const baseMarginPt = Math.max(0, mmToPt(config.marginMm));
  const bindingPt = Math.max(0, mmToPt(config.bindingMarginMm));
  const isEvenPage = pageIndex % 2 === 1;
  const leftMarginPt = baseMarginPt + (config.mirrorMargins && isEvenPage ? 0 : bindingPt);
  const rightMarginPt = baseMarginPt + (config.mirrorMargins && isEvenPage ? bindingPt : 0);
  const topMarginPt = baseMarginPt;
  const bottomMarginPt = baseMarginPt;

  const usableWidthPt = Math.max(36, pageWidthPt - leftMarginPt - rightMarginPt);
  const usableHeightPt = Math.max(36, pageHeightPt - topMarginPt - bottomMarginPt);

  // Account for calibration scaling when calculating safe printable capacity
  const effectiveUsableWidthPt = usableWidthPt / scaleX;
  const effectiveUsableHeightPt = usableHeightPt / scaleY;

  let cellPt: number;
  let cols: number;
  let rows: number;

  if (config.gridMode === 'count') {
    cols = Math.max(1, Math.min(250, Math.round(config.fixedCols || 20)));
    rows = Math.max(1, Math.min(250, Math.round(config.fixedRows || 20)));
    cellPt = Math.min(effectiveUsableWidthPt / cols, effectiveUsableHeightPt / rows);
  } else {
    const minSpacing = config.unit === 'in' ? 1 / MM_PER_INCH : 1;
    const rawSpacing = Math.max(minSpacing, config.spacingValue || (config.unit === 'in' ? 0.25 : 5));
    cellPt = Math.max(2.5, valueToPt(rawSpacing, config.unit));
    cols = wholeCells(effectiveUsableWidthPt, cellPt);
    rows = wholeCells(effectiveUsableHeightPt, cellPt);
  }

  const gridWidthPt = cols * cellPt;
  const gridHeightPt = rows * cellPt;
  const offsetXPt = leftMarginPt + (usableWidthPt - gridWidthPt) / 2;
  const offsetYPt = topMarginPt + (usableHeightPt - gridHeightPt) / 2;

  let marginWarning: string | null = null;
  const halfGridW = (gridWidthPt * scaleX) / 2;
  const halfGridH = (gridHeightPt * scaleY) / 2;
  const centerXPt = leftMarginPt + usableWidthPt / 2;
  const centerYPt = topMarginPt + usableHeightPt / 2;
  const safeMinMarginPt = mmToPt(4);
  if (
    centerXPt - halfGridW < safeMinMarginPt ||
    pageWidthPt - (centerXPt + halfGridW) < safeMinMarginPt ||
    centerYPt - halfGridH < safeMinMarginPt ||
    pageHeightPt - (centerYPt + halfGridH) < safeMinMarginPt
  ) {
    marginWarning =
      'Calibration scaling pushes grid near the physical printer edge (< 4mm). Increase margins if lines clip.';
  }

  return {
    pageWidthPt,
    pageHeightPt,
    usableWidthPt,
    usableHeightPt,
    cellPt,
    cellMm: ptToMm(cellPt),
    cellIn: ptToIn(cellPt),
    cols,
    rows,
    totalCells: cols * rows,
    gridWidthPt,
    gridHeightPt,
    offsetXPt,
    offsetYPt,
    marginWarning,
  };
}

export interface FloorPlanScaleOption {
  ratio: number;
  label: string;
  system: 'metric' | 'imperial';
}

export const FLOOR_PLAN_SCALES: FloorPlanScaleOption[] = [
  { ratio: 20, label: '1:20 (5 cm = 1 m)', system: 'metric' },
  { ratio: 25, label: '1:25 (4 cm = 1 m)', system: 'metric' },
  { ratio: 50, label: '1:50 (2 cm = 1 m)', system: 'metric' },
  { ratio: 100, label: '1:100 (1 cm = 1 m)', system: 'metric' },
  { ratio: 200, label: '1:200 (5 mm = 1 m)', system: 'metric' },
  { ratio: 48, label: '1/4" = 1 ft (1:48)', system: 'imperial' },
  { ratio: 96, label: '1/8" = 1 ft (1:96)', system: 'imperial' },
];

export interface FloorPlanFitResult {
  drawingWidthMm: number;
  drawingLengthMm: number;
  usableWidthMm: number;
  usableHeightMm: number;
  fitsSinglePage: boolean;
  recommendedScale: FloorPlanScaleOption | null;
  tiledCols: number;
  tiledRows: number;
  totalTiles: number;
  tileColsCap: number;
  tileRowsCap: number;
  overlapCells: number;
  gridSquareRealLabel: string;
}

export function computeFloorPlanFit(
  roomWidth: number,
  roomLength: number,
  roomUnit: 'm' | 'ft',
  paperSize: PaperSizeId,
  orientation: Orientation,
  marginMm: number,
  scaleRatio: number,
  tileOverlapMm = 12,
  cellMm?: number,
  scaleX = 1,
  scaleY = 1,
  binding = 0
): FloorPlanFitResult {
  const { widthMm, heightMm } = getPageDimensionsPt(paperSize, orientation);
  const sx = clampScaleFactor(scaleX);
  const sy = clampScaleFactor(scaleY);
  const rawUsableWidthMm = Math.max(0, widthMm - marginMm * 2 - binding);
  const rawUsableHeightMm = Math.max(0, heightMm - marginMm * 2);
  const usableWidthMm = rawUsableWidthMm / Math.max(1, sx);
  const usableHeightMm = rawUsableHeightMm / Math.max(1, sy);

  const roomWidthMm = roomUnit === 'm' ? roomWidth * 1000 : roomWidth * 304.8;
  const roomLengthMm = roomUnit === 'm' ? roomLength * 1000 : roomLength * 304.8;

  const drawingWidthMm = roomWidthMm / scaleRatio;
  const drawingLengthMm = roomLengthMm / scaleRatio;

  const fitsSinglePage = drawingWidthMm <= usableWidthMm + 1e-9 && drawingLengthMm <= usableHeightMm + 1e-9;

  const system = roomUnit === 'm' ? 'metric' : 'imperial';
  const candidates = FLOOR_PLAN_SCALES.filter((s) => s.system === system);
  const recommendedScale =
    candidates.find((s) => roomWidthMm / s.ratio <= usableWidthMm && roomLengthMm / s.ratio <= usableHeightMm) ||
    null;

  const resolvedCellMm = Math.max(0.01, cellMm && Number.isFinite(cellMm) ? cellMm : roomUnit === 'm' ? 5 : 6.35);
  const tileColsCap = Math.floor(usableWidthMm / resolvedCellMm + 1e-8);
  const tileRowsCap = Math.floor(usableHeightMm / resolvedCellMm + 1e-8);
  const maxOverlapCells = Math.max(1, Math.floor(Math.min(tileColsCap, tileRowsCap) / 3));
  const overlapCells = Math.max(1, Math.min(maxOverlapCells, Math.round(tileOverlapMm / resolvedCellMm)));
  const stepCols = Math.max(1, tileColsCap - overlapCells);
  const stepRows = Math.max(1, tileRowsCap - overlapCells);
  const totalGridCols = Math.max(1, Math.ceil(drawingWidthMm / resolvedCellMm - 1e-8));
  const totalGridRows = Math.max(1, Math.ceil(drawingLengthMm / resolvedCellMm - 1e-8));
  const tiledCols = Math.max(1, Math.ceil(Math.max(1, totalGridCols - overlapCells) / stepCols));
  const tiledRows = Math.max(1, Math.ceil(Math.max(1, totalGridRows - overlapCells) / stepRows));

  const real = resolvedCellMm * scaleRatio / (roomUnit === 'm' ? 1000 : 304.8);
  const gridSquareRealLabel = roomUnit === 'm'
    ? `${+resolvedCellMm.toFixed(4)} mm square = ${+real.toFixed(5)} m`
    : `${+(resolvedCellMm / 25.4).toFixed(5)} in square = ${+real.toFixed(5)} ft`;

  return {
    tileColsCap, tileRowsCap, overlapCells,
    drawingWidthMm,
    drawingLengthMm,
    usableWidthMm: Number(usableWidthMm.toFixed(1)),
    usableHeightMm: Number(usableHeightMm.toFixed(1)),
    fitsSinglePage,
    recommendedScale,
    tiledCols,
    tiledRows,
    totalTiles: tiledCols * tiledRows,
    gridSquareRealLabel,
  };
}

const VALID_PATTERNS = new Set<PaperPattern>([
  'square-grid',
  'blank',
  'lined',
  'cornell',
  'isometric',
  'polar',
  'dot-grid',
  'hexagonal',
  'semi-log',
  'coordinate-plane',
  'multiplication-grid',
  'staff',
  'guitar-tab',
  'calibration',
]);

/**
 * URL Hash configuration sharing (never uses query params so SEO canonical stays clean).
 */
export function encodeConfigToHash(config: Partial<PaperConfig>): string {
  const params = new URLSearchParams();
  const keys: (keyof PaperConfig)[] = [
    'pattern',
    'paperSize',
    'orientation',
    'unit',
    'marginMm',
    'bindingMarginMm',
    'mirrorMargins',
    'pageCount',
    'showPageNumbers',
    'gridMode',
    'spacingValue',
    'fixedCols',
    'fixedRows',
    'majorEvery',
    'lineColor',
    'majorLineColor',
    'backgroundColor',
    'lineWidthPt',
    'opacity',
    'showMarginRule',
    'showBorder',
    'dotRadiusPt',
    'logCycles',
    'hexOrientation',
    'polarAngleStep',
    'polarShowLabels',
    'coordPerPage',
    'coordShowNumbers',
    'multSize',
    'staffType',
    'staffCount',
    'engineeringStyle',
    'blueprintStyle',
    'roomWidth',
    'roomLength',
    'roomUnit',
    'floorScaleRatio',
    'showRoom',
    'tiledEnabled',
    'tileOverlapMm',
  ];
  for (const key of keys) {
    const val = config[key];
    if (val !== undefined && val !== null) {
      params.set(key, String(val));
    }
  }
  return `#${params.toString()}`;
}

export function decodeConfigFromHash(hash: string, base: PaperConfig): PaperConfig {
  if (!hash || hash.length <= 1) return base;
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  const params = new URLSearchParams(raw);
  const next: PaperConfig = { ...base };

  const pattern = params.get('pattern') as PaperPattern | null;
  if (pattern && VALID_PATTERNS.has(pattern)) next.pattern = pattern;

  const paperSize = params.get('paperSize') as PaperSizeId | null;
  if (paperSize && paperSize in PAPER_SIZES) next.paperSize = paperSize;

  const orientation = params.get('orientation');
  if (orientation === 'portrait' || orientation === 'landscape') next.orientation = orientation;

  const unit = params.get('unit');
  if (unit === 'mm' || unit === 'in') next.unit = unit;

  const gridMode = params.get('gridMode');
  if (gridMode === 'spacing' || gridMode === 'count') next.gridMode = gridMode;

  const numField = (k: 'marginMm' | 'bindingMarginMm' | 'pageCount' | 'spacingValue' | 'fixedCols' | 'fixedRows' | 'majorEvery' | 'lineWidthPt' | 'opacity' | 'dotRadiusPt' | 'logCycles' | 'staffCount' | 'roomWidth' | 'roomLength' | 'floorScaleRatio' | 'tileOverlapMm', min: number, max: number) => {
    const v = params.get(k);
    if (v !== null) {
      const n = Number(v);
      if (Number.isFinite(n)) {
        next[k] = Math.min(max, Math.max(min, n));
      }
    }
  };

  numField('marginMm', 0, 50);
  numField('bindingMarginMm', 0, 40);
  numField('pageCount', 1, 200);
  numField('spacingValue', next.unit === 'in' ? 1 / MM_PER_INCH : 1, next.unit === 'in' ? 100 : 2540);
  numField('fixedCols', 1, 200);
  numField('fixedRows', 1, 200);
  numField('majorEvery', 0, 20);
  numField('lineWidthPt', 0.15, 3);
  if (params.has('lineWidthPt')) {
    next.majorLineWidthPt = Number(
      Math.max(next.lineWidthPt * 1.65, next.lineWidthPt + 0.35).toFixed(2)
    );
  }
  numField('opacity', 0.1, 1);
  numField('dotRadiusPt', 0.4, 3.0);
  numField('logCycles', 1, 6);
  numField('staffCount', 4, 16);

  numField('floorScaleRatio', 10, 500);
  numField('tileOverlapMm', 5, 30);

  const boolField = (k: 'mirrorMargins' | 'showPageNumbers' | 'showMarginRule' | 'showBorder' | 'polarShowLabels' | 'coordShowNumbers' | 'engineeringStyle' | 'blueprintStyle' | 'showRoom' | 'tiledEnabled') => {
    const v = params.get(k);
    if (v === 'true' || v === 'false') {
      next[k] = v === 'true';
    }
  };
  boolField('mirrorMargins');
  boolField('showPageNumbers');
  boolField('showMarginRule');
  boolField('showBorder');
  boolField('polarShowLabels');
  boolField('coordShowNumbers');
  boolField('engineeringStyle');
  boolField('blueprintStyle');
  boolField('showRoom');
  boolField('tiledEnabled');

  const colorField = (k: 'lineColor' | 'majorLineColor' | 'backgroundColor') => {
    const v = params.get(k);
    if (v && /^#[0-9a-fA-F]{6}$/.test(v)) next[k] = v;
  };
  colorField('lineColor');
  colorField('majorLineColor');
  colorField('backgroundColor');

  const hex = params.get('hexOrientation');
  if (hex === 'flat' || hex === 'pointy') next.hexOrientation = hex;

  const polar = Number(params.get('polarAngleStep'));
  if (polar === 15 || polar === 30) next.polarAngleStep = polar;

  const coordPer = Number(params.get('coordPerPage'));
  if (coordPer === 1 || coordPer === 4) next.coordPerPage = coordPer;

  const multSize = Number(params.get('multSize'));
  if (multSize === 10 || multSize === 12) next.multSize = multSize;

  const staffType = params.get('staffType');
  if (staffType === 'standard' || staffType === 'grand') next.staffType = staffType;

  const roomUnit = params.get('roomUnit');
  if (roomUnit === 'm' || roomUnit === 'ft') next.roomUnit = roomUnit;
  const [minRoom, maxRoom] = roomLimits(next.roomUnit);
  numField('roomWidth', minRoom, maxRoom);
  numField('roomLength', minRoom, maxRoom);

  return next;
}

export const MAX_PDF_PAGES = 200;

export function planLayout(c: PaperConfig) {
  const margin = c.tiledEnabled ? Math.max(10, c.marginMm) : c.marginMm;
  const binding = c.tiledEnabled ? 0 : c.bindingMarginMm;
  const metrics = computeGridMetrics({...c, marginMm: margin, bindingMarginMm: binding});
  const fit = computeFloorPlanFit(c.roomWidth, c.roomLength, c.roomUnit, c.paperSize,
    c.orientation, margin, c.floorScaleRatio, c.tileOverlapMm, metrics.cellMm,
    c.scaleX, c.scaleY, binding);
  const error = !Number.isFinite(fit.totalTiles) || fit.totalTiles > MAX_PDF_PAGES
    ? 'Maximum 200 sheets. Choose a larger sheet or a smaller drawing scale.'
    : Math.min(fit.tileColsCap, fit.tileRowsCap) < 2
      ? 'Choose smaller grid spacing or a larger sheet for overlap.'
      : '';
  return { ...fit, cellPt: metrics.cellPt, error };
}

export function previewSize(c: PaperConfig) {
  const { widthPt, heightPt } = getPageDimensionsPt(c.paperSize, c.orientation);
  const scale = 1200 / Math.min(widthPt, heightPt);
  return { width: Math.round(widthPt * scale), height: Math.round(heightPt * scale) };
}
