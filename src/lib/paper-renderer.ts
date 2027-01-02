import {
  clampScaleFactor,
  computeGridMetrics,
  planLayout,
  getPageDimensionsPt,
  mmToPt,
  inToPt,
  ptToIn,
  ptToMm,
  valueToPt,
  type GridMetrics,
  type PaperConfig,
} from './units';

export type VectorPrimitive =
  | {
      kind: 'line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: string;
      widthPt: number;
      opacity?: number;
      dashed?: boolean;
    }
  | {
      kind: 'rect';
      x: number;
      y: number;
      w: number;
      h: number;
      stroke?: string;
      strokeWidthPt?: number;
      fill?: string;
      opacity?: number;
    }
  | {
      kind: 'circle';
      cx: number;
      cy: number;
      r: number;
      stroke?: string;
      strokeWidthPt?: number;
      fill?: string;
      opacity?: number;
    }
  | {
      kind: 'text';
      x: number;
      y: number;
      text: string;
      sizePt: number;
      color: string;
      anchor?: 'start' | 'middle' | 'end';
      bold?: boolean;
    };

export interface PaperScene {
  widthPt: number;
  heightPt: number;
  usableCenterXPt: number;
  usableCenterYPt: number;
  backgroundColor: string;
  primitives: VectorPrimitive[];
  metrics: GridMetrics;
  summaryText: string;
}

export function computeUsableBox(config: PaperConfig, pageIndex = 0) {
  const { widthPt, heightPt } = getPageDimensionsPt(config.paperSize, config.orientation);
  const baseMarginPt = Math.max(0, mmToPt(config.marginMm));
  const bindingPt = Math.max(0, mmToPt(config.bindingMarginMm));
  const isEven = pageIndex % 2 === 1;
  const rawLeft = baseMarginPt + (config.mirrorMargins && isEven ? 0 : bindingPt);
  const rawRight = widthPt - baseMarginPt - (config.mirrorMargins && isEven ? bindingPt : 0);
  const rawTop = baseMarginPt;
  const rawBottom = heightPt - baseMarginPt;
  const rawUsableW = Math.max(36, rawRight - rawLeft);
  const rawUsableH = Math.max(36, rawBottom - rawTop);
  const centerXPt = rawLeft + rawUsableW / 2;
  const centerYPt = rawTop + rawUsableH / 2;

  const sx = config.pattern === 'calibration' ? 1 : clampScaleFactor(config.scaleX);
  const sy = config.pattern === 'calibration' ? 1 : clampScaleFactor(config.scaleY);

  // Patterns outside square-grid/dot-grid/blank/calibration shrink their drawing frame
  // when scaleX/scaleY > 1 so scaling in PDF export never clips border lines or labels.
  const needsBoxShrink =
    config.pattern !== 'blank' &&
    config.pattern !== 'square-grid' &&
    config.pattern !== 'dot-grid' &&
    config.pattern !== 'calibration';

  const shrinkX = needsBoxShrink ? Math.max(1, sx) : 1;
  const shrinkY = needsBoxShrink ? Math.max(1, sy) : 1;
  const usableW = Math.max(36, rawUsableW / shrinkX);
  const usableH = Math.max(36, rawUsableH / shrinkY);
  const leftPt = centerXPt - usableW / 2;
  const rightPt = centerXPt + usableW / 2;
  const topPt = centerYPt - usableH / 2;
  const bottomPt = centerYPt + usableH / 2;

  return {
    widthPt,
    heightPt,
    baseMarginPt,
    leftPt,
    rightPt,
    topPt,
    bottomPt,
    usableW,
    usableH,
    centerXPt,
    centerYPt,
  };
}

/**
 * Pure mathematical vector scene builder shared by:
 * 1) Live SVG preview in the browser
 * 2) Exact-scale pdf-lib vector PDF export
 * 3) Build-time static PNG preview generator
 * Coordinates use top-left origin in pt (converted to bottom-left in pdf-lib).
 */
export function buildPaperScene(config: PaperConfig, pageIndex = 0): PaperScene {
  const metrics = computeGridMetrics(config, pageIndex);
  const box = computeUsableBox(config, pageIndex);
  const { widthPt, heightPt, baseMarginPt, leftPt, rightPt, topPt, bottomPt, usableW, usableH } = box;
  const primitives: VectorPrimitive[] = [];

  // Respect user-chosen colors directly (defaults for Blueprint & Engineering live in src/data/pages.ts)
  const backgroundColor = config.backgroundColor || '#FFFFFF';
  const lineColor = config.lineColor || '#94A3B8';
  const majorLineColor = config.majorLineColor || '#475569';
  const minorWidth = Math.max(0.2, config.lineWidthPt || 0.45);
  const majorWidth = Math.max(config.majorLineWidthPt || 0.9, minorWidth * 1.55, minorWidth + 0.3);

  let summaryText = `${metrics.cols} × ${metrics.rows} squares`;

  switch (config.pattern) {
    case 'blank': {
      if (config.showBorder) {
        primitives.push({
          kind: 'rect',
          x: leftPt,
          y: topPt,
          w: usableW,
          h: usableH,
          stroke: lineColor,
          strokeWidthPt: minorWidth,
          opacity: config.opacity,
        });
      }
      summaryText = `Blank sheet (${config.pageCount} ${config.pageCount === 1 ? 'page' : 'pages'})`;
      break;
    }

    case 'square-grid': {
      let { cols, rows, cellPt, offsetXPt, offsetYPt, gridWidthPt } = metrics;

      // Engineering computation pad header box
      let startY = offsetYPt;
      let effRows = rows;
      if (config.engineeringStyle) {
        const headerH = mmToPt(14);
        const headerGap = mmToPt(4);
        const sx = clampScaleFactor(config.scaleX);
        const sy = clampScaleFactor(config.scaleY);
        const halfEffH = usableH / Math.max(1, sy) / 2;
        const headerY = box.centerYPt - halfEffH;
        const effBottom = box.centerYPt + halfEffH;
        startY = headerY + headerH + headerGap;
        const effAvailH = Math.max(36, effBottom - startY);
        const effAvailW = Math.max(36, usableW / Math.max(1, sx));

        if (config.gridMode === 'count') {
          cellPt = Math.min(effAvailW / cols, effAvailH / rows);
          gridWidthPt = cols * cellPt;
          offsetXPt = leftPt + (usableW - gridWidthPt) / 2;
          effRows = rows;
        } else {
          effRows = Math.max(1, Math.floor(effAvailH / cellPt));
        }

        primitives.push({
          kind: 'rect',
          x: offsetXPt,
          y: headerY,
          w: gridWidthPt,
          h: headerH,
          stroke: majorLineColor,
          strokeWidthPt: Math.max(1.0, majorWidth),
        });
        primitives.push({
          kind: 'line',
          x1: offsetXPt + gridWidthPt * 0.35,
          y1: headerY,
          x2: offsetXPt + gridWidthPt * 0.35,
          y2: headerY + headerH,
          color: majorLineColor,
          widthPt: Math.max(0.8, minorWidth * 1.3),
        });
        primitives.push({
          kind: 'line',
          x1: offsetXPt + gridWidthPt * 0.72,
          y1: headerY,
          x2: offsetXPt + gridWidthPt * 0.72,
          y2: headerY + headerH,
          color: majorLineColor,
          widthPt: Math.max(0.8, minorWidth * 1.3),
        });
      }

      const actualGridH = effRows * cellPt;

      for (let c = 0; c <= cols; c++) {
        const x = offsetXPt + c * cellPt;
        const isMajor =
          c === 0 || c === cols || (config.majorEvery > 0 && c % config.majorEvery === 0);
        primitives.push({
          kind: 'line',
          x1: x,
          y1: startY,
          x2: x,
          y2: startY + actualGridH,
          color: isMajor ? majorLineColor : lineColor,
          widthPt: isMajor ? majorWidth : minorWidth,
          opacity: isMajor ? Math.min(1, config.opacity + 0.1) : config.opacity,
        });
      }

      for (let r = 0; r <= effRows; r++) {
        const y = startY + r * cellPt;
        const isMajor =
          r === 0 || r === effRows || (config.majorEvery > 0 && r % config.majorEvery === 0);
        primitives.push({
          kind: 'line',
          x1: offsetXPt,
          y1: y,
          x2: offsetXPt + gridWidthPt,
          y2: y,
          color: isMajor ? majorLineColor : lineColor,
          widthPt: isMajor ? majorWidth : minorWidth,
          opacity: isMajor ? Math.min(1, config.opacity + 0.1) : config.opacity,
        });
      }

      if (config.showRoom && !config.tiledEnabled) {
        const fit = planLayout(config);
        if (fit.fitsSinglePage) {
          const w = mmToPt(fit.drawingWidthMm);
          const h = mmToPt(fit.drawingLengthMm);
          const x = box.centerXPt - w / 2;
          const y = box.centerYPt - h / 2;
          const color = '#B63B3B';
          primitives.push({ kind: 'rect', x, y, w, h, stroke: color, strokeWidthPt: 1.4 });
          const label = `${config.roomWidth} × ${config.roomLength} ${config.roomUnit}   1:${config.floorScaleRatio}`;
          primitives.push({kind: 'text', x: box.centerXPt, y: y >= 20 ? y - 5 : y + 11,
            text: label, color, sizePt: 8, anchor: 'middle', bold: true});
        }
      }
      summaryText = `${cols} × ${effRows} grid (${ptToMm(cellPt).toFixed(2)} mm / ${ptToIn(cellPt).toFixed(3)} in)`;
      break;
    }

    case 'lined': {
      const spacingPt = Math.max(8, valueToPt(config.spacingValue || 7.1, config.unit));
      const headerTop = topPt + mmToPt(22);
      const lineCount = Math.max(1, Math.floor((bottomPt - headerTop) / spacingPt));

      for (let i = 0; i <= lineCount; i++) {
        const y = headerTop + i * spacingPt;
        primitives.push({
          kind: 'line',
          x1: leftPt,
          y1: y,
          x2: rightPt,
          y2: y,
          color: lineColor,
          widthPt: minorWidth,
          opacity: config.opacity,
        });
      }

      if (config.showMarginRule) {
        const marginX = leftPt + inToPt(1.1);
        if (marginX < rightPt - 40) {
          primitives.push({
            kind: 'line',
            x1: marginX,
            y1: topPt,
            x2: marginX,
            y2: bottomPt,
            color: config.marginRuleColor || '#E11D48',
            widthPt: 0.75,
            opacity: 0.75,
          });
        }
      }
      summaryText = `${lineCount} ruled lines (${(spacingPt / (72 / 25.4)).toFixed(1)} mm spacing)`;
      break;
    }

    case 'cornell': {
      const headerH = mmToPt(24);
      const summaryH = mmToPt(44);
      const cueW = usableW * 0.3;
      const bodyTop = topPt + headerH;
      const bodyBottom = bottomPt - summaryH;
      const spacingPt = Math.max(12, valueToPt(config.spacingValue || 7.1, config.unit));

      // Outer frame
      const cornellFrameW = Math.max(1.0, majorWidth);
      primitives.push({
        kind: 'rect',
        x: leftPt,
        y: topPt,
        w: usableW,
        h: usableH,
        stroke: majorLineColor,
        strokeWidthPt: cornellFrameW,
      });

      // Header divider & Summary divider & Cue column divider
      primitives.push({
        kind: 'line',
        x1: leftPt,
        y1: bodyTop,
        x2: rightPt,
        y2: bodyTop,
        color: majorLineColor,
        widthPt: cornellFrameW,
      });
      primitives.push({
        kind: 'line',
        x1: leftPt,
        y1: bodyBottom,
        x2: rightPt,
        y2: bodyBottom,
        color: majorLineColor,
        widthPt: cornellFrameW,
      });
      primitives.push({
        kind: 'line',
        x1: leftPt + cueW,
        y1: bodyTop,
        x2: leftPt + cueW,
        y2: bodyBottom,
        color: majorLineColor,
        widthPt: cornellFrameW,
      });

      // Section labels
      primitives.push({
        kind: 'text',
        x: leftPt + 8,
        y: topPt + 15,
        text: 'TOPIC / COURSE',
        sizePt: 8,
        color: majorLineColor,
        bold: true,
      });
      primitives.push({
        kind: 'text',
        x: rightPt - 110,
        y: topPt + 15,
        text: 'DATE:',
        sizePt: 8,
        color: majorLineColor,
        bold: true,
      });
      primitives.push({
        kind: 'text',
        x: leftPt + 8,
        y: bodyTop + 14,
        text: 'CUES / QUESTIONS',
        sizePt: 7.5,
        color: majorLineColor,
        bold: true,
      });
      primitives.push({
        kind: 'text',
        x: leftPt + cueW + 8,
        y: bodyTop + 14,
        text: 'NOTES',
        sizePt: 7.5,
        color: majorLineColor,
        bold: true,
      });
      primitives.push({
        kind: 'text',
        x: leftPt + 8,
        y: bodyBottom + 14,
        text: 'SUMMARY',
        sizePt: 7.5,
        color: majorLineColor,
        bold: true,
      });

      // Note area ruled lines
      for (let y = bodyTop + 26; y < bodyBottom - 4; y += spacingPt) {
        primitives.push({
          kind: 'line',
          x1: leftPt + cueW + 6,
          y1: y,
          x2: rightPt - 6,
          y2: y,
          color: lineColor,
          widthPt: minorWidth,
          opacity: config.opacity,
        });
      }

      // Summary ruled lines
      for (let y = bodyBottom + 26; y < bottomPt - 4; y += spacingPt) {
        primitives.push({
          kind: 'line',
          x1: leftPt + 6,
          y1: y,
          x2: rightPt - 6,
          y2: y,
          color: lineColor,
          widthPt: minorWidth,
          opacity: config.opacity,
        });
      }

      summaryText = `Cornell Layout (30% Cue / 70% Notes / Summary)`;
      break;
    }

    case 'dot-grid': {
      const MAX_DOTS = 16000;
      let { cols, rows, cellPt, offsetXPt, offsetYPt } = metrics;
      let densityCapped = false;
      if ((cols + 1) * (rows + 1) > MAX_DOTS) {
        const minSafeCellPt = Math.sqrt(
          (metrics.usableWidthPt * metrics.usableHeightPt) / (MAX_DOTS * 0.92)
        );
        cellPt = Math.max(cellPt, minSafeCellPt);
        const effW = metrics.usableWidthPt / clampScaleFactor(config.scaleX);
        const effH = metrics.usableHeightPt / clampScaleFactor(config.scaleY);
        cols = Math.max(1, Math.floor(effW / cellPt));
        rows = Math.max(1, Math.floor(effH / cellPt));
        offsetXPt = leftPt + (usableW - cols * cellPt) / 2;
        offsetYPt = topPt + (usableH - rows * cellPt) / 2;
        densityCapped = true;
      }
      const r = Math.max(0.4, config.dotRadiusPt || 1.0);
      for (let row = 0; row <= rows; row++) {
        for (let col = 0; col <= cols; col++) {
          primitives.push({
            kind: 'circle',
            cx: offsetXPt + col * cellPt,
            cy: offsetYPt + row * cellPt,
            r,
            fill: lineColor,
            opacity: config.opacity,
          });
        }
      }
      summaryText = `${(cols + 1) * (rows + 1)} dots (${cols} × ${rows} intervals${densityCapped ? ', density capped' : ''})`;
      break;
    }

    case 'isometric': {
      const stepPt = Math.max(6, valueToPt(config.spacingValue || 5, config.unit));
      const dx = stepPt * Math.cos(Math.PI / 6); // sqrt(3)/2 * step
      const dy = stepPt * 0.5;
      const tan30 = Math.tan(Math.PI / 6); // 1 / sqrt(3)

      // Clip-box helper for line segments against [leftPt, rightPt] x [topPt, bottomPt]
      const clipAndPush = (x1: number, y1: number, x2: number, y2: number, isMajor: boolean) => {
        // Liang-Barsky clipping
        let t0 = 0;
        let t1 = 1;
        const p = [-(x2 - x1), x2 - x1, -(y2 - y1), y2 - y1];
        const q = [x1 - leftPt, rightPt - x1, y1 - topPt, bottomPt - y1];
        for (let i = 0; i < 4; i++) {
          if (p[i] === 0) {
            if (q[i] < 0) return;
          } else {
            const t = q[i] / p[i];
            if (p[i] < 0) {
              if (t > t1) return;
              if (t > t0) t0 = t;
            } else {
              if (t < t0) return;
              if (t < t1) t1 = t;
            }
          }
        }
        primitives.push({
          kind: 'line',
          x1: x1 + t0 * (x2 - x1),
          y1: y1 + t0 * (y2 - y1),
          x2: x1 + t1 * (x2 - x1),
          y2: y1 + t1 * (y2 - y1),
          color: isMajor ? majorLineColor : lineColor,
          widthPt: isMajor ? majorWidth : minorWidth,
          opacity: config.opacity,
        });
      };

      // Vertical lines
      let vIdx = 0;
      for (let x = leftPt; x <= rightPt + 0.1; x += dx) {
        clipAndPush(x, topPt, x, bottomPt, config.majorEvery > 0 && vIdx % config.majorEvery === 0);
        vIdx++;
      }

      // +30 deg & -30 deg diagonal lines
      const span = usableW + usableH;
      let dIdx = 0;
      for (let yStart = topPt - span; yStart <= bottomPt + span; yStart += stepPt) {
        const isMajor = config.majorEvery > 0 && dIdx % config.majorEvery === 0;
        clipAndPush(leftPt, yStart, rightPt, yStart + usableW * tan30, isMajor);
        clipAndPush(leftPt, yStart, rightPt, yStart - usableW * tan30, isMajor);
        dIdx++;
      }

      primitives.push({
        kind: 'rect',
        x: leftPt,
        y: topPt,
        w: usableW,
        h: usableH,
        stroke: majorLineColor,
        strokeWidthPt: Math.max(0.8, majorWidth),
      });

      summaryText = `30°/60° Isometric Grid (${(stepPt / (72 / 25.4)).toFixed(1)} mm edge, Δy=${(dy / (72 / 25.4)).toFixed(2)} mm)`;
      break;
    }

    case 'hexagonal': {
      const sidePt = Math.max(6, valueToPt(config.spacingValue || 0.25, config.unit));
      const flat = config.hexOrientation !== 'pointy';
      const sqrt3 = Math.sqrt(3);
      // Deduplicate shared edges across adjacent hexagons so opacity stays uniform & PDF stays lean
      const seenEdges = new Set<string>();

      const drawHex = (cx: number, cy: number) => {
        const pts: [number, number][] = [];
        for (let i = 0; i < 6; i++) {
          const angleDeg = flat ? 60 * i : 60 * i - 30;
          const rad = (Math.PI / 180) * angleDeg;
          pts.push([cx + sidePt * Math.cos(rad), cy + sidePt * Math.sin(rad)]);
        }
        for (let i = 0; i < 6; i++) {
          const [x1, y1] = pts[i];
          const [x2, y2] = pts[(i + 1) % 6];
          const a = `${x1.toFixed(1)},${y1.toFixed(1)}`;
          const b = `${x2.toFixed(1)},${y2.toFixed(1)}`;
          const key = a < b ? `${a}|${b}` : `${b}|${a}`;
          if (seenEdges.has(key)) continue;
          seenEdges.add(key);
          primitives.push({
            kind: 'line',
            x1,
            y1,
            x2,
            y2,
            color: lineColor,
            widthPt: minorWidth,
            opacity: config.opacity,
          });
        }
      };

      let count = 0;
      if (flat) {
        const colStep = 1.5 * sidePt;
        const rowStep = sqrt3 * sidePt;
        const cols = Math.floor((usableW - sidePt * 2) / colStep) + 1;
        const rows = Math.floor((usableH - rowStep) / rowStep) + 1;
        for (let c = 0; c < cols; c++) {
          const cx = leftPt + sidePt + c * colStep;
          const yOffset = c % 2 === 1 ? rowStep / 2 : 0;
          for (let r = 0; r < rows; r++) {
            const cy = topPt + rowStep / 2 + r * rowStep + yOffset;
            if (cy + rowStep / 2 <= bottomPt + 0.5 && cx + sidePt <= rightPt + 0.5) {
              drawHex(cx, cy);
              count++;
            }
          }
        }
      } else {
        const colStep = sqrt3 * sidePt;
        const rowStep = 1.5 * sidePt;
        const cols = Math.floor((usableW - colStep) / colStep) + 1;
        const rows = Math.floor((usableH - sidePt * 2) / rowStep) + 1;
        for (let r = 0; r < rows; r++) {
          const cy = topPt + sidePt + r * rowStep;
          const xOffset = r % 2 === 1 ? colStep / 2 : 0;
          for (let c = 0; c < cols; c++) {
            const cx = leftPt + colStep / 2 + c * colStep + xOffset;
            if (cx + colStep / 2 <= rightPt + 0.5 && cy + sidePt <= bottomPt + 0.5) {
              drawHex(cx, cy);
              count++;
            }
          }
        }
      }
      summaryText = `${count} regular hexagons (${flat ? 'Flat-top' : 'Pointy-top'})`;
      break;
    }

    case 'polar': {
      const cx = leftPt + usableW / 2;
      const cy = topPt + usableH / 2;
      const maxR = Math.min(usableW, usableH) / 2 - (config.polarShowLabels ? 18 : 4);
      const ringStepPt = Math.max(8, valueToPt(config.spacingValue || 10, config.unit));
      const rings = Math.max(3, Math.floor(maxR / ringStepPt));

      for (let i = 1; i <= rings; i++) {
        const r = i * ringStepPt;
        const isMajor = i === rings || (config.majorEvery > 0 && i % config.majorEvery === 0);
        primitives.push({
          kind: 'circle',
          cx,
          cy,
          r,
          stroke: isMajor ? majorLineColor : lineColor,
          strokeWidthPt: isMajor ? majorWidth : minorWidth,
          opacity: config.opacity,
        });
      }

      const angleStep = config.polarAngleStep === 30 ? 30 : 15;
      const outerR = rings * ringStepPt;
      for (let deg = 0; deg < 360; deg += angleStep) {
        const rad = (-deg * Math.PI) / 180;
        const isCardinal = deg % 90 === 0;
        const isMajor = deg % 30 === 0;
        primitives.push({
          kind: 'line',
          x1: cx,
          y1: cy,
          x2: cx + outerR * Math.cos(rad),
          y2: cy + outerR * Math.sin(rad),
          color: isCardinal || isMajor ? majorLineColor : lineColor,
          widthPt: isCardinal ? majorWidth : minorWidth,
          opacity: config.opacity,
        });

        if (config.polarShowLabels && deg % 30 === 0) {
          const labelR = outerR + 11;
          primitives.push({
            kind: 'text',
            x: cx + labelR * Math.cos(rad),
            y: cy + labelR * Math.sin(rad) + 3,
            text: `${deg}°`,
            sizePt: 7.5,
            color: majorLineColor,
            anchor: 'middle',
          });
        }
      }
      summaryText = `Polar Grid (${rings} rings, ${angleStep}° spokes)`;
      break;
    }

    case 'semi-log': {
      const cycles = Math.max(1, Math.min(6, Math.round(config.logCycles || 3)));
      const linearCols = Math.max(8, Math.min(60, Math.round(config.fixedCols || 20)));
      const padLeft = 22;
      const gx = leftPt + padLeft;
      const gw = usableW - padLeft;
      const gy = topPt;
      const gh = usableH;
      const cycleH = gh / cycles;
      const colW = gw / linearCols;

      // Vertical linear lines
      for (let c = 0; c <= linearCols; c++) {
        const x = gx + c * colW;
        const isMajor = c === 0 || c === linearCols || c % 5 === 0;
        primitives.push({
          kind: 'line',
          x1: x,
          y1: gy,
          x2: x,
          y2: gy + gh,
          color: isMajor ? majorLineColor : lineColor,
          widthPt: isMajor ? majorWidth : minorWidth,
          opacity: config.opacity,
        });
      }

      // Horizontal logarithmic lines (bottom-up decade cycles)
      for (let cyc = 0; cyc < cycles; cyc++) {
        const cycleBottomY = gy + gh - cyc * cycleH;
        // Cycle decade boundary (10^cyc)
        primitives.push({
          kind: 'line',
          x1: gx,
          y1: cycleBottomY,
          x2: gx + gw,
          y2: cycleBottomY,
          color: majorLineColor,
          widthPt: majorWidth,
        });
        primitives.push({
          kind: 'text',
          x: gx - 4,
          y: cycleBottomY + 2.5,
          text: `10^${cyc}`,
          sizePt: 6.5,
          color: majorLineColor,
          anchor: 'end',
        });

        for (let sub = 2; sub <= 9; sub++) {
          const y = cycleBottomY - Math.log10(sub) * cycleH;
          primitives.push({
            kind: 'line',
            x1: gx,
            y1: y,
            x2: gx + gw,
            y2: y,
            color: lineColor,
            widthPt: minorWidth,
            opacity: config.opacity,
          });
          if (cycles <= 4 || sub === 2 || sub === 5) {
            primitives.push({
              kind: 'text',
              x: gx - 4,
              y: y + 2.2,
              text: String(sub),
              sizePt: 6,
              color: lineColor,
              anchor: 'end',
            });
          }
        }
      }
      // Top boundary
      primitives.push({
        kind: 'line',
        x1: gx,
        y1: gy,
        x2: gx + gw,
        y2: gy,
        color: majorLineColor,
        widthPt: majorWidth,
      });
      primitives.push({
        kind: 'text',
        x: gx - 4,
        y: gy + 2.5,
        text: `10^${cycles}`,
        sizePt: 6.5,
        color: majorLineColor,
        anchor: 'end',
      });

      summaryText = `${cycles}-Cycle Semi-Log Y × ${linearCols} Linear X Divisions`;
      break;
    }

    case 'coordinate-plane': {
      const perPage = config.coordPerPage === 4 ? 4 : 1;
      const gap = mmToPt(10);
      const boxes: { x: number; y: number; w: number; h: number }[] =
        perPage === 4
          ? [
              { x: leftPt, y: topPt, w: (usableW - gap) / 2, h: (usableH - gap) / 2 },
              {
                x: leftPt + (usableW + gap) / 2,
                y: topPt,
                w: (usableW - gap) / 2,
                h: (usableH - gap) / 2,
              },
              {
                x: leftPt,
                y: topPt + (usableH + gap) / 2,
                w: (usableW - gap) / 2,
                h: (usableH - gap) / 2,
              },
              {
                x: leftPt + (usableW + gap) / 2,
                y: topPt + (usableH + gap) / 2,
                w: (usableW - gap) / 2,
                h: (usableH - gap) / 2,
              },
            ]
          : [{ x: leftPt, y: topPt, w: usableW, h: usableH }];

      const halfUnits = perPage === 4 ? 10 : 12;

      for (const box of boxes) {
        const size = Math.min(box.w, box.h);
        const step = size / (halfUnits * 2);
        const bx = box.x + (box.w - size) / 2;
        const by = box.y + (box.h - size) / 2;
        const cx = bx + size / 2;
        const cy = by + size / 2;

        const axisWidth = Math.max(1.3, majorWidth);
        for (let i = -halfUnits; i <= halfUnits; i++) {
          const x = cx + i * step;
          const y = cy + i * step;
          const isAxis = i === 0;
          primitives.push({
            kind: 'line',
            x1: x,
            y1: by,
            x2: x,
            y2: by + size,
            color: isAxis ? '#0F172A' : lineColor,
            widthPt: isAxis ? axisWidth : minorWidth,
            opacity: isAxis ? 1 : config.opacity,
          });
          primitives.push({
            kind: 'line',
            x1: bx,
            y1: y,
            x2: bx + size,
            y2: y,
            color: isAxis ? '#0F172A' : lineColor,
            widthPt: isAxis ? axisWidth : minorWidth,
            opacity: isAxis ? 1 : config.opacity,
          });

          if (config.coordShowNumbers && i !== 0 && (perPage === 1 ? i % 2 === 0 : i % 5 === 0)) {
            primitives.push({
              kind: 'text',
              x: x,
              y: cy + 9,
              text: String(i),
              sizePt: perPage === 4 ? 5.5 : 6.5,
              color: '#334155',
              anchor: 'middle',
            });
            primitives.push({
              kind: 'text',
              x: cx - 4,
              y: cy - i * step + 2.2,
              text: String(i),
              sizePt: perPage === 4 ? 5.5 : 6.5,
              color: '#334155',
              anchor: 'end',
            });
          }
        }

        // Axis labels X and Y
        primitives.push({
          kind: 'text',
          x: bx + size - 4,
          y: cy - 5,
          text: 'x',
          sizePt: 8,
          color: '#0F172A',
          anchor: 'end',
          bold: true,
        });
        primitives.push({
          kind: 'text',
          x: cx + 7,
          y: by + 9,
          text: 'y',
          sizePt: 8,
          color: '#0F172A',
          anchor: 'start',
          bold: true,
        });
      }

      summaryText = `${perPage === 4 ? '4 Planes per Sheet' : 'Full-Page 4-Quadrant Plane'} (-${halfUnits} to +${halfUnits})`;
      break;
    }

    case 'multiplication-grid': {
      // Strictly blank multiplication table grid (zero pre-filled problem worksheets)
      const n = config.multSize === 10 ? 10 : 12;
      const totalCols = n + 1;
      const headerH = mmToPt(14);
      const avail = Math.min(usableW, usableH - headerH);
      const cell = avail / totalCols;
      const startX = leftPt + (usableW - avail) / 2;
      const startY = topPt + headerH;

      primitives.push({
        kind: 'text',
        x: startX + avail / 2,
        y: topPt + 12,
        text: `BLANK ${n} × ${n} MULTIPLICATION GRID`,
        sizePt: 11,
        color: majorLineColor,
        anchor: 'middle',
        bold: true,
      });

      // Shaded header row & column
      primitives.push({
        kind: 'rect',
        x: startX,
        y: startY,
        w: avail,
        h: cell,
        fill: '#EEF2F6',
      });
      primitives.push({
        kind: 'rect',
        x: startX,
        y: startY,
        w: cell,
        h: avail,
        fill: '#EEF2F6',
      });

      for (let i = 0; i <= totalCols; i++) {
        const isBold = i === 0 || i === 1 || i === totalCols;
        primitives.push({
          kind: 'line',
          x1: startX + i * cell,
          y1: startY,
          x2: startX + i * cell,
          y2: startY + avail,
          color: isBold ? majorLineColor : lineColor,
          widthPt: isBold ? majorWidth : minorWidth,
          opacity: isBold ? Math.min(1, config.opacity + 0.1) : config.opacity,
        });
        primitives.push({
          kind: 'line',
          x1: startX,
          y1: startY + i * cell,
          x2: startX + avail,
          y2: startY + i * cell,
          color: isBold ? majorLineColor : lineColor,
          widthPt: isBold ? majorWidth : minorWidth,
          opacity: isBold ? Math.min(1, config.opacity + 0.1) : config.opacity,
        });
      }

      // Header labels × and 1..N (inner cells strictly empty)
      primitives.push({
        kind: 'text',
        x: startX + cell / 2,
        y: startY + cell / 2 + 4,
        text: '×',
        sizePt: 11,
        color: '#0F172A',
        anchor: 'middle',
        bold: true,
      });
      for (let k = 1; k <= n; k++) {
        primitives.push({
          kind: 'text',
          x: startX + (k + 0.5) * cell,
          y: startY + cell / 2 + 3.5,
          text: String(k),
          sizePt: 9.5,
          color: '#0F172A',
          anchor: 'middle',
          bold: true,
        });
        primitives.push({
          kind: 'text',
          x: startX + cell / 2,
          y: startY + (k + 0.5) * cell + 3.5,
          text: String(k),
          sizePt: 9.5,
          color: '#0F172A',
          anchor: 'middle',
          bold: true,
        });
      }

      summaryText = `Blank ${n} × ${n} Multiplication Grid`;
      break;
    }

    case 'staff': {
      // Strictly blank music manuscript staves (no piano keyboards)
      const isGrand = config.staffType === 'grand';
      const systems = Math.max(4, Math.min(14, config.staffCount || (isGrand ? 5 : 10)));
      const lineGap = isGrand ? 4.8 : 5.4;
      const staffH = lineGap * 4;
      const grandPairGap = lineGap * 3.8;
      const blockH = isGrand ? staffH * 2 + grandPairGap : staffH;
      const headerOffset = mmToPt(18);
      const availH = usableH - headerOffset;
      const spacing = systems > 1 ? (availH - systems * blockH) / (systems - 1) : 0;

      let renderedSystems = 0;
      for (let s = 0; s < systems; s++) {
        const y0 = topPt + headerOffset + s * (blockH + Math.max(12, spacing));
        if (y0 + blockH > bottomPt + 1) break;
        renderedSystems++;

        const drawFiveLines = (topY: number) => {
          for (let l = 0; l < 5; l++) {
            primitives.push({
              kind: 'line',
              x1: leftPt,
              y1: topY + l * lineGap,
              x2: rightPt,
              y2: topY + l * lineGap,
              color: lineColor,
              widthPt: minorWidth,
              opacity: config.opacity,
            });
          }
        };

        const barWidth = Math.max(0.9, minorWidth * 1.4);
        drawFiveLines(y0);
        if (isGrand) {
          drawFiveLines(y0 + staffH + grandPairGap);
          // Connecting vertical barlines on left & right
          primitives.push({
            kind: 'line',
            x1: leftPt,
            y1: y0,
            x2: leftPt,
            y2: y0 + blockH,
            color: majorLineColor,
            widthPt: Math.max(1.2, barWidth * 1.15),
          });
          primitives.push({
            kind: 'line',
            x1: rightPt,
            y1: y0,
            x2: rightPt,
            y2: y0 + blockH,
            color: majorLineColor,
            widthPt: Math.max(1.2, barWidth * 1.15),
          });
        } else {
          primitives.push({
            kind: 'line',
            x1: leftPt,
            y1: y0,
            x2: leftPt,
            y2: y0 + staffH,
            color: majorLineColor,
            widthPt: barWidth,
          });
          primitives.push({
            kind: 'line',
            x1: rightPt,
            y1: y0,
            x2: rightPt,
            y2: y0 + staffH,
            color: majorLineColor,
            widthPt: barWidth,
          });
        }
      }

      summaryText = isGrand
        ? `${renderedSystems} Blank Grand Staff Systems`
        : `${renderedSystems} Blank 5-Line Music Staves`;
      break;
    }

    case 'guitar-tab': {
      // Strictly blank 6-string guitar tablature (no chord diagrams or fretboards)
      const systems = Math.max(4, Math.min(12, config.staffCount || 8));
      const lineGap = 6.2;
      const tabH = lineGap * 5;
      const headerOffset = mmToPt(18);
      const availH = usableH - headerOffset;
      const spacing = systems > 1 ? (availH - systems * tabH) / (systems - 1) : 0;

      let renderedTabSystems = 0;
      for (let s = 0; s < systems; s++) {
        const y0 = topPt + headerOffset + s * (tabH + Math.max(14, spacing));
        if (y0 + tabH > bottomPt + 1) break;
        renderedTabSystems++;

        for (let l = 0; l < 6; l++) {
          primitives.push({
            kind: 'line',
            x1: leftPt,
            y1: y0 + l * lineGap,
            x2: rightPt,
            y2: y0 + l * lineGap,
            color: lineColor,
            widthPt: minorWidth,
            opacity: config.opacity,
          });
        }
        // Left & right barlines + center measure divider
        const tabBarWidth = Math.max(0.9, minorWidth * 1.4);
        for (const bx of [leftPt, leftPt + usableW / 2, rightPt]) {
          primitives.push({
            kind: 'line',
            x1: bx,
            y1: y0,
            x2: bx,
            y2: y0 + tabH,
            color: majorLineColor,
            widthPt: tabBarWidth,
          });
        }
        // TAB vertical label
        primitives.push({
          kind: 'text',
          x: leftPt + 8,
          y: y0 + lineGap * 1.4,
          text: 'T',
          sizePt: 7.5,
          color: majorLineColor,
          anchor: 'middle',
          bold: true,
        });
        primitives.push({
          kind: 'text',
          x: leftPt + 8,
          y: y0 + lineGap * 2.9,
          text: 'A',
          sizePt: 7.5,
          color: majorLineColor,
          anchor: 'middle',
          bold: true,
        });
        primitives.push({
          kind: 'text',
          x: leftPt + 8,
          y: y0 + lineGap * 4.4,
          text: 'B',
          sizePt: 7.5,
          color: majorLineColor,
          anchor: 'middle',
          bold: true,
        });
      }
      summaryText = `${renderedTabSystems} Blank 6-String Guitar Tab Staves`;
      break;
    }

    case 'calibration': {
      // Precision 100mm (X & Y) + 4-inch calibration rulers (adaptive for A5 through A3/Tabloid)
      const isCompact = usableW < 420;
      const startX = leftPt + (isCompact ? mmToPt(4) : mmToPt(12));
      const startY = topPt + (isCompact ? mmToPt(20) : mmToPt(28));
      const len100mm = mmToPt(100);
      const len4in = inToPt(4);

      if (isCompact) {
        primitives.push({
          kind: 'text',
          x: leftPt,
          y: topPt + 10,
          text: 'PRINTABLEPAPERPDF — PRINTER CALIBRATION (100% / ACTUAL SIZE)',
          sizePt: 7.8,
          color: '#0F172A',
          bold: true,
        });
        primitives.push({
          kind: 'text',
          x: leftPt,
          y: topPt + 21,
          text: 'Measure X and Y 100mm or 4" bars with a metal ruler, then enter values on /print-calibration/.',
          sizePt: 6.6,
          color: '#475569',
        });
      } else {
        primitives.push({
          kind: 'text',
          x: leftPt,
          y: topPt + 13,
          text: 'PRINTABLEPAPERPDF — PRINTER SCALE CALIBRATION (PRINT AT 100% / ACTUAL SIZE)',
          sizePt: 9,
          color: '#0F172A',
          bold: true,
        });
        primitives.push({
          kind: 'text',
          x: leftPt,
          y: topPt + 25,
          text: 'Measure X (Horizontal) and Y (Vertical) 100mm or 4-inch bars with a physical ruler, then enter readings on /print-calibration/.',
          sizePt: 7.2,
          color: '#475569',
        });
      }

      // Horizontal 100mm ruler
      primitives.push({
        kind: 'line',
        x1: startX,
        y1: startY,
        x2: startX + len100mm,
        y2: startY,
        color: '#0F172A',
        widthPt: 1.2,
      });
      for (let mm = 0; mm <= 100; mm++) {
        const x = startX + mmToPt(mm);
        const tick = mm % 10 === 0 ? 14 : mm % 5 === 0 ? 9 : 5;
        primitives.push({
          kind: 'line',
          x1: x,
          y1: startY,
          x2: x,
          y2: startY + tick,
          color: '#0F172A',
          widthPt: mm % 10 === 0 ? 0.9 : 0.45,
        });
        if (mm % 10 === 0) {
          primitives.push({
            kind: 'text',
            x,
            y: startY + 23,
            text: `${mm}`,
            sizePt: 6.5,
            color: '#0F172A',
            anchor: 'middle',
          });
        }
      }
      primitives.push({
        kind: 'text',
        x: startX + len100mm / 2,
        y: startY - 6,
        text: 'X-AXIS TARGET: 100.0 mm',
        sizePt: 8,
        color: '#1D5B9B',
        anchor: 'middle',
        bold: true,
      });

      // Horizontal 4-inch ruler
      const y4in = startY + (isCompact ? mmToPt(18) : mmToPt(22));
      primitives.push({
        kind: 'line',
        x1: startX,
        y1: y4in,
        x2: startX + len4in,
        y2: y4in,
        color: '#0F172A',
        widthPt: 1.2,
      });
      for (let e = 0; e <= 32; e++) {
        const x = startX + inToPt(e / 8);
        const tick = e % 8 === 0 ? 14 : e % 4 === 0 ? 10 : e % 2 === 0 ? 7 : 4.5;
        primitives.push({
          kind: 'line',
          x1: x,
          y1: y4in,
          x2: x,
          y2: y4in + tick,
          color: '#0F172A',
          widthPt: e % 8 === 0 ? 0.9 : 0.45,
        });
        if (e % 8 === 0) {
          primitives.push({
            kind: 'text',
            x,
            y: y4in + 23,
            text: `${e / 8}"`,
            sizePt: 6.5,
            color: '#0F172A',
            anchor: 'middle',
          });
        }
      }
      primitives.push({
        kind: 'text',
        x: startX + len4in / 2,
        y: y4in - 6,
        text: 'X-AXIS TARGET: 4.00 INCHES',
        sizePt: 8,
        color: '#1D5B9B',
        anchor: 'middle',
        bold: true,
      });

      // Vertical 100mm ruler
      const vx = startX;
      const vy = y4in + (isCompact ? mmToPt(18) : mmToPt(22));
      primitives.push({
        kind: 'line',
        x1: vx,
        y1: vy,
        x2: vx,
        y2: vy + len100mm,
        color: '#0F172A',
        widthPt: 1.2,
      });
      for (let mm = 0; mm <= 100; mm++) {
        const y = vy + mmToPt(mm);
        const tick = mm % 10 === 0 ? 14 : mm % 5 === 0 ? 9 : 5;
        primitives.push({
          kind: 'line',
          x1: vx,
          y1: y,
          x2: vx + tick,
          y2: y,
          color: '#0F172A',
          widthPt: mm % 10 === 0 ? 0.9 : 0.45,
        });
        if (mm % 10 === 0) {
          primitives.push({
            kind: 'text',
            x: vx + 18,
            y: y + 2.5,
            text: `${mm}mm`,
            sizePt: 6.5,
            color: '#0F172A',
            anchor: 'start',
          });
        }
      }
      primitives.push({
        kind: 'text',
        x: vx + (isCompact ? 42 : 52),
        y: vy + len100mm / 2,
        text: isCompact ? 'Y: 100.0 mm' : 'Y-AXIS TARGET: 100.0 mm',
        sizePt: isCompact ? 7.2 : 8,
        color: '#2E6F4E',
        anchor: 'start',
        bold: true,
      });

      // Vertical 4-inch ruler
      const vxIn = startX + (isCompact ? mmToPt(56) : mmToPt(78));
      primitives.push({
        kind: 'line',
        x1: vxIn,
        y1: vy,
        x2: vxIn,
        y2: vy + len4in,
        color: '#0F172A',
        widthPt: 1.2,
      });
      for (let e = 0; e <= 32; e++) {
        const y = vy + inToPt(e / 8);
        const tick = e % 8 === 0 ? 14 : e % 4 === 0 ? 10 : e % 2 === 0 ? 7 : 4.5;
        primitives.push({
          kind: 'line',
          x1: vxIn,
          y1: y,
          x2: vxIn + tick,
          y2: y,
          color: '#0F172A',
          widthPt: e % 8 === 0 ? 0.9 : 0.45,
        });
        if (e % 8 === 0) {
          primitives.push({
            kind: 'text',
            x: vxIn + 18,
            y: y + 2.5,
            text: `${e / 8}"`,
            sizePt: 6.5,
            color: '#0F172A',
            anchor: 'start',
          });
        }
      }
      primitives.push({
        kind: 'text',
        x: vxIn + (isCompact ? 30 : 38),
        y: vy + len4in / 2,
        text: isCompact ? 'Y: 4.00"' : 'Y-AXIS TARGET: 4.00"',
        sizePt: isCompact ? 7.2 : 8,
        color: '#2E6F4E',
        anchor: 'start',
        bold: true,
      });

      summaryText = `Dual X/Y Calibration Sheet (100.0 mm & 4.00 in)`;
      break;
    }
  }

  if (config.showPageNumbers) {
    primitives.push({
      kind: 'text',
      x: widthPt / 2,
      y: heightPt - Math.max(12, baseMarginPt / 2),
      text: `${pageIndex + 1}`,
      sizePt: 8,
      color: config.blueprintStyle ? '#D8ECFF' : '#64748B',
      anchor: 'middle',
    });
  }

  return {
    widthPt,
    heightPt,
    usableCenterXPt: box.centerXPt,
    usableCenterYPt: box.centerYPt,
    backgroundColor,
    primitives,
    metrics,
    summaryText,
  };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderSceneToSvg(scene: PaperScene, ariaLabel = 'Printable paper preview'): string {
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${scene.widthPt.toFixed(2)} ${scene.heightPt.toFixed(2)}" role="img" aria-label="${escapeXml(ariaLabel)}" class="paper-svg-preview">`,
    `<rect x="0" y="0" width="${scene.widthPt.toFixed(2)}" height="${scene.heightPt.toFixed(2)}" fill="${scene.backgroundColor}" />`,
  ];

  for (const p of scene.primitives) {
    if (p.kind === 'line') {
      const op = p.opacity !== undefined && p.opacity < 1 ? ` stroke-opacity="${p.opacity}"` : '';
      const dash = p.dashed ? ` stroke-dasharray="3 2"` : '';
      parts.push(
        `<line x1="${p.x1.toFixed(2)}" y1="${p.y1.toFixed(2)}" x2="${p.x2.toFixed(2)}" y2="${p.y2.toFixed(2)}" stroke="${p.color}" stroke-width="${p.widthPt.toFixed(2)}"${op}${dash} />`
      );
    } else if (p.kind === 'rect') {
      const fill = p.fill || 'none';
      const stroke = p.stroke ? ` stroke="${p.stroke}" stroke-width="${(p.strokeWidthPt || 0.7).toFixed(2)}"` : '';
      const op = p.opacity !== undefined && p.opacity < 1 ? ` opacity="${p.opacity}"` : '';
      parts.push(
        `<rect x="${p.x.toFixed(2)}" y="${p.y.toFixed(2)}" width="${p.w.toFixed(2)}" height="${p.h.toFixed(2)}" fill="${fill}"${stroke}${op} />`
      );
    } else if (p.kind === 'circle') {
      const fill = p.fill || 'none';
      const stroke = p.stroke ? ` stroke="${p.stroke}" stroke-width="${(p.strokeWidthPt || 0.6).toFixed(2)}"` : '';
      const op = p.opacity !== undefined && p.opacity < 1 ? ` opacity="${p.opacity}"` : '';
      parts.push(
        `<circle cx="${p.cx.toFixed(2)}" cy="${p.cy.toFixed(2)}" r="${p.r.toFixed(2)}" fill="${fill}"${stroke}${op} />`
      );
    } else if (p.kind === 'text') {
      const anchor = p.anchor || 'start';
      const weight = p.bold ? ' font-weight="700"' : '';
      parts.push(
        `<text x="${p.x.toFixed(2)}" y="${p.y.toFixed(2)}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="${p.sizePt.toFixed(1)}" fill="${p.color}" text-anchor="${anchor}"${weight}>${escapeXml(p.text)}</text>`
      );
    }
  }

  parts.push('</svg>');
  return parts.join('');
}
