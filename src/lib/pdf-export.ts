import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { buildPaperScene } from './paper-renderer';
import {
  clampScaleFactor,
  computeFloorPlanFit,
  getPageDimensionsPt,
  mmToPt,
  ptToMm,
  valueToPt,
  type PaperConfig,
} from './units';

function hexToRgb(hex: string) {
  const clean = (hex || '#000000').replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  return rgb(r, g, b);
}

/**
 * Generates an exact-scale vector PDF (zero rasterization) using pdf-lib.
 * Applies printer X/Y calibration around page center (except on the calibration ruler sheet itself).
 */
export async function generatePaperPdfBytes(config: PaperConfig): Promise<Uint8Array> {
  if (config.tiledEnabled && config.pattern === 'square-grid') {
    return generateTiledFloorPlanPdfBytes(config);
  }

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle('GridSheet Studio — Exact-Scale Printable Paper');
  pdfDoc.setCreator('GridSheet Studio (Client-Side Vector Engine)');
  pdfDoc.setProducer('pdf-lib');

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageCount = Math.max(1, Math.min(200, Math.round(config.pageCount || 1)));
  // Never scale the calibration sheet itself — it must output exact 100.0mm / 4.00in rulers
  const sx = config.pattern === 'calibration' ? 1 : clampScaleFactor(config.scaleX);
  const sy = config.pattern === 'calibration' ? 1 : clampScaleFactor(config.scaleY);

  for (let pIdx = 0; pIdx < pageCount; pIdx++) {
    const scene = buildPaperScene(config, pIdx);
    const page = pdfDoc.addPage([scene.widthPt, scene.heightPt]);
    // Scale around usable box center so duplex binding margins stay accurate
    const cx = scene.usableCenterXPt ?? scene.widthPt / 2;
    const cy = scene.usableCenterYPt ?? scene.heightPt / 2;

    const tx = (x: number) => cx + (x - cx) * sx;
    const ty = (y: number) => scene.heightPt - (cy + (y - cy) * sy);

    // Background fill if non-white
    if (scene.backgroundColor.toLowerCase() !== '#ffffff') {
      page.drawRectangle({
        x: 0,
        y: 0,
        width: scene.widthPt,
        height: scene.heightPt,
        color: hexToRgb(scene.backgroundColor),
      });
    }

    for (const prim of scene.primitives) {
      if (prim.kind === 'line') {
        page.drawLine({
          start: { x: tx(prim.x1), y: ty(prim.y1) },
          end: { x: tx(prim.x2), y: ty(prim.y2) },
          thickness: prim.widthPt,
          color: hexToRgb(prim.color),
          opacity: prim.opacity ?? 1,
        });
      } else if (prim.kind === 'rect') {
        const x1 = tx(prim.x);
        const yTop = ty(prim.y);
        const w = prim.w * sx;
        const h = prim.h * sy;
        page.drawRectangle({
          x: x1,
          y: yTop - h,
          width: w,
          height: h,
          color: prim.fill ? hexToRgb(prim.fill) : undefined,
          borderColor: prim.stroke ? hexToRgb(prim.stroke) : undefined,
          borderWidth: prim.stroke ? prim.strokeWidthPt || 0.7 : 0,
          opacity: prim.opacity ?? 1,
          borderOpacity: prim.opacity ?? 1,
        });
      } else if (prim.kind === 'circle') {
        // Use drawEllipse with independent X/Y radii so asymmetric printer calibration
        // restores true circularity on polar rings and keeps spoke endpoints locked.
        page.drawEllipse({
          x: tx(prim.cx),
          y: ty(prim.cy),
          xScale: prim.r * sx,
          yScale: prim.r * sy,
          color: prim.fill ? hexToRgb(prim.fill) : undefined,
          borderColor: prim.stroke ? hexToRgb(prim.stroke) : undefined,
          borderWidth: prim.stroke ? prim.strokeWidthPt || 0.6 : 0,
          opacity: prim.opacity ?? 1,
          borderOpacity: prim.opacity ?? 1,
        });
      } else if (prim.kind === 'text') {
        const font = prim.bold ? fontBold : fontRegular;
        const textWidth = font.widthOfTextAtSize(prim.text, prim.sizePt);
        let drawX = tx(prim.x);
        if (prim.anchor === 'middle') drawX -= textWidth / 2;
        else if (prim.anchor === 'end') drawX -= textWidth;
        page.drawText(prim.text, {
          x: drawX,
          y: ty(prim.y),
          size: prim.sizePt,
          font,
          color: hexToRgb(prim.color),
        });
      }
    }
  }

  return pdfDoc.save();
}

/**
 * Built-in Tiled Print multi-page vector PDF exporter for oversized floor plans & large grids.
 * Phase-aligns overlap margins to exact integer grid cells, preserves global major-line cadence,
 * accounts for X/Y printer calibration bounds, and draws the clipped room boundary frame.
 */
export async function generateTiledFloorPlanPdfBytes(config: PaperConfig): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle('GridSheet Studio — Tiled Multi-Page Vector Grid PDF');
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const fallbackCellPt = config.roomUnit === 'm' ? mmToPt(5) : 18; // 5mm or 1/4"
  const requestedCellPt =
    config.spacingValue && Number.isFinite(config.spacingValue) && config.spacingValue > 0
      ? Math.max(mmToPt(2), valueToPt(config.spacingValue, config.unit))
      : fallbackCellPt;
  const cellPt = config.gridMode === 'spacing' ? requestedCellPt : fallbackCellPt;
  const cellMm = ptToMm(cellPt);
  const majorEvery =
    typeof config.majorEvery === 'number' && config.majorEvery >= 0
      ? Math.round(config.majorEvery)
      : config.roomUnit === 'm'
        ? 2
        : 4;

  const sx = clampScaleFactor(config.scaleX);
  const sy = clampScaleFactor(config.scaleY);

  const { widthPt, heightPt } = getPageDimensionsPt(config.paperSize, config.orientation);
  const marginPt = Math.max(mmToPt(10), mmToPt(config.marginMm));
  const usableW = widthPt - marginPt * 2;
  const usableH = heightPt - marginPt * 2;
  const effUsableW = usableW / Math.max(1, sx);
  const effUsableH = usableH / Math.max(1, sy);

  const fit = computeFloorPlanFit(
    config.roomWidth,
    config.roomLength,
    config.roomUnit,
    config.paperSize,
    config.orientation,
    Math.max(10, config.marginMm),
    config.floorScaleRatio,
    config.tileOverlapMm,
    cellMm,
    sx,
    sy
  );

  const tileCols = Math.max(4, Math.floor(effUsableW / cellPt));
  const tileRows = Math.max(4, Math.floor(effUsableH / cellPt));
  const maxOverlapCells = Math.max(1, Math.floor(Math.min(tileCols, tileRows) / 3));
  const overlapCells = Math.max(
    1,
    Math.min(maxOverlapCells, Math.round(mmToPt(config.tileOverlapMm || 12) / cellPt))
  );
  const overlapPt = overlapCells * cellPt;
  const actualOverlapMm = Number((overlapCells * cellMm).toFixed(1));
  const stepCols = Math.max(1, tileCols - overlapCells);
  const stepRows = Math.max(1, tileRows - overlapCells);

  const drawingWPt = mmToPt(fit.drawingWidthMm);
  const drawingHPt = mmToPt(fit.drawingLengthMm);
  const totalGridCols = Math.max(1, Math.ceil(drawingWPt / cellPt));
  const totalGridRows = Math.max(1, Math.ceil(drawingHPt / cellPt));
  const tiledCols = Math.max(1, Math.ceil(Math.max(1, totalGridCols - overlapCells) / stepCols));
  const tiledRows = Math.max(1, Math.ceil(Math.max(1, totalGridRows - overlapCells) / stepRows));

  const minorWidthPt = Math.max(0.2, config.lineWidthPt || 0.45);
  const majorWidthPt = Math.max(config.majorLineWidthPt || 0.85, minorWidthPt * 1.55, minorWidthPt + 0.3);
  const lineCol = hexToRgb(config.lineColor || '#94A3B8');
  const majorCol = hexToRgb(config.majorLineColor || '#334155');
  const guideCol = rgb(0.11, 0.36, 0.61);
  const roomCol = rgb(0.71, 0.23, 0.23);

  const gridW = tileCols * cellPt;
  const gridH = tileRows * cellPt;
  const startX = marginPt + (usableW - gridW) / 2;
  const startY = marginPt + (usableH - gridH) / 2;

  for (let row = 0; row < tiledRows; row++) {
    for (let col = 0; col < tiledCols; col++) {
      const page = pdfDoc.addPage([widthPt, heightPt]);
      const cx = widthPt / 2;
      const cy = heightPt / 2;
      const tx = (x: number) => cx + (x - cx) * sx;
      const ty = (y: number) => heightPt - (cy + (y - cy) * sy);

      const gCol0 = col * stepCols;
      const gRow0 = row * stepRows;

      // Draw phase-aligned grid with global major-line cadence so taped tiles match seamlessly
      for (let c = 0; c <= tileCols; c++) {
        const x = startX + c * cellPt;
        const gIdx = gCol0 + c;
        const isMajor =
          c === 0 || c === tileCols || (majorEvery > 0 && gIdx % majorEvery === 0);
        page.drawLine({
          start: { x: tx(x), y: ty(startY) },
          end: { x: tx(x), y: ty(startY + gridH) },
          thickness: isMajor ? majorWidthPt : minorWidthPt,
          color: isMajor ? majorCol : lineCol,
          opacity: config.opacity ?? 0.9,
        });
      }
      for (let r = 0; r <= tileRows; r++) {
        const y = startY + r * cellPt;
        const gIdx = gRow0 + r;
        const isMajor =
          r === 0 || r === tileRows || (majorEvery > 0 && gIdx % majorEvery === 0);
        page.drawLine({
          start: { x: tx(startX), y: ty(y) },
          end: { x: tx(startX + gridW), y: ty(y) },
          thickness: isMajor ? majorWidthPt : minorWidthPt,
          color: isMajor ? majorCol : lineCol,
          opacity: config.opacity ?? 0.9,
        });
      }

      // Draw clipped scaled room boundary outline across tiles
      const winX0 = gCol0 * cellPt;
      const winY0 = gRow0 * cellPt;
      const winX1 = winX0 + gridW;
      const winY1 = winY0 + gridH;
      const rx0 = Math.max(0, winX0);
      const ry0 = Math.max(0, winY0);
      const rx1 = Math.min(drawingWPt, winX1);
      const ry1 = Math.min(drawingHPt, winY1);

      if (rx1 > rx0 && ry1 > ry0) {
        const px0 = startX + (rx0 - winX0);
        const py0 = startY + (ry0 - winY0);
        const px1 = startX + (rx1 - winX0);
        const py1 = startY + (ry1 - winY0);

        if (rx0 === 0) {
          page.drawLine({
            start: { x: tx(px0), y: ty(py0) },
            end: { x: tx(px0), y: ty(py1) },
            thickness: 1.4,
            color: roomCol,
          });
        }
        if (rx1 === drawingWPt) {
          page.drawLine({
            start: { x: tx(px1), y: ty(py0) },
            end: { x: tx(px1), y: ty(py1) },
            thickness: 1.4,
            color: roomCol,
          });
        }
        if (ry0 === 0) {
          page.drawLine({
            start: { x: tx(px0), y: ty(py0) },
            end: { x: tx(px1), y: ty(py0) },
            thickness: 1.4,
            color: roomCol,
          });
        }
        if (ry1 === drawingHPt) {
          page.drawLine({
            start: { x: tx(px0), y: ty(py1) },
            end: { x: tx(px1), y: ty(py1) },
            thickness: 1.4,
            color: roomCol,
          });
        }
      }

      // Grid-snapped overlap glue-zone dashed guide lines on right/bottom join edges
      if (col < tiledCols - 1) {
        const gx = startX + gridW - overlapPt;
        page.drawLine({
          start: { x: tx(gx), y: ty(startY) },
          end: { x: tx(gx), y: ty(startY + gridH) },
          thickness: 0.9,
          color: guideCol,
          dashArray: [4, 3],
        });
      }
      if (row < tiledRows - 1) {
        const gy = startY + gridH - overlapPt;
        page.drawLine({
          start: { x: tx(startX), y: ty(gy) },
          end: { x: tx(startX + gridW), y: ty(gy) },
          thickness: 0.9,
          color: guideCol,
          dashArray: [4, 3],
        });
      }

      // Corner alignment crop crosshairs
      const corners: [number, number][] = [
        [startX, startY],
        [startX + gridW, startY],
        [startX, startY + gridH],
        [startX + gridW, startY + gridH],
      ];
      for (const [kx, ky] of corners) {
        page.drawLine({
          start: { x: tx(kx - 7), y: ty(ky) },
          end: { x: tx(kx + 7), y: ty(ky) },
          thickness: 0.85,
          color: guideCol,
        });
        page.drawLine({
          start: { x: tx(kx), y: ty(ky - 7) },
          end: { x: tx(kx), y: ty(ky + 7) },
          thickness: 0.85,
          color: guideCol,
        });
      }

      // Header tile identifier (e.g. R1-C2)
      const tileCode = `R${row + 1}-C${col + 1}`;
      page.drawText(
        `TILE ${tileCode} of ${tiledRows}×${tiledCols}  |  Scale 1:${config.floorScaleRatio}  |  Room: ${config.roomWidth}×${config.roomLength} ${config.roomUnit}  |  Overlap: ${overlapCells} cells (${actualOverlapMm}mm)`,
        {
          x: startX,
          y: heightPt - marginPt + 8,
          size: 7.2,
          font: fontBold,
          color: guideCol,
        }
      );
      page.drawText(
        'Align corner crosshairs (+) and dashed grid-snapped overlap lines. Red outline marks scaled room boundary.',
        {
          x: startX,
          y: marginPt - 14,
          size: 6.8,
          font: fontRegular,
          color: rgb(0.35, 0.42, 0.5),
        }
      );
    }
  }

  return pdfDoc.save();
}

export interface CanvasExportPayload {
  cols: number;
  rows: number;
  showAxes: boolean;
  showNumbers?: boolean;
  filledCells: Record<string, string>; // "c,r" -> "#RRGGBB"
  lines: { x1: number; y1: number; x2: number; y2: number; color: string; width: number }[];
  strokes: { points: { x: number; y: number }[]; color: string; width: number }[];
}

export async function exportVirtualCanvasPdfBytes(
  payload: CanvasExportPayload,
  paperSize: 'letter' | 'a4' = 'letter',
  calibration?: { scaleX?: number; scaleY?: number }
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle('GridSheet Studio — Virtual Graph Paper Drawing');
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const sx = clampScaleFactor(calibration?.scaleX ?? 1);
  const sy = clampScaleFactor(calibration?.scaleY ?? 1);

  const { widthPt, heightPt } = getPageDimensionsPt(paperSize, 'landscape');
  const page = pdfDoc.addPage([widthPt, heightPt]);
  const margin = mmToPt(12);
  const availW = (widthPt - margin * 2) / Math.max(1, sx);
  const availH = (heightPt - margin * 2) / Math.max(1, sy);
  const cell = Math.min(availW / payload.cols, availH / payload.rows);
  const gridW = cell * payload.cols;
  const gridH = cell * payload.rows;
  const ox = (widthPt - gridW) / 2;
  const oy = (heightPt - gridH) / 2;
  const cx = widthPt / 2;
  const cy = heightPt / 2;

  const tx = (topX: number) => cx + (topX - cx) * sx;
  const toPdfY = (topY: number) => heightPt - (cy + (topY - cy) * sy);

  // 1. Filled cells
  for (const [key, color] of Object.entries(payload.filledCells)) {
    const [cStr, rStr] = key.split(',');
    const c = Number(cStr);
    const r = Number(rStr);
    if (c >= 0 && c < payload.cols && r >= 0 && r < payload.rows) {
      page.drawRectangle({
        x: tx(ox + c * cell),
        y: toPdfY(oy + (r + 1) * cell),
        width: cell * sx,
        height: cell * sy,
        color: hexToRgb(color),
      });
    }
  }

  // 2. Grid lines
  for (let c = 0; c <= payload.cols; c++) {
    const x = tx(ox + c * cell);
    const isMajor = c % 5 === 0 || c === payload.cols;
    page.drawLine({
      start: { x, y: toPdfY(oy) },
      end: { x, y: toPdfY(oy + gridH) },
      thickness: isMajor ? 0.7 : 0.35,
      color: isMajor ? rgb(0.45, 0.52, 0.62) : rgb(0.78, 0.83, 0.88),
    });
  }
  for (let r = 0; r <= payload.rows; r++) {
    const y = oy + r * cell;
    const isMajor = r % 5 === 0 || r === payload.rows;
    page.drawLine({
      start: { x: tx(ox), y: toPdfY(y) },
      end: { x: tx(ox + gridW), y: toPdfY(y) },
      thickness: isMajor ? 0.7 : 0.35,
      color: isMajor ? rgb(0.45, 0.52, 0.62) : rgb(0.78, 0.83, 0.88),
    });
  }

  // 3. Axes
  if (payload.showAxes) {
    const midC = Math.floor(payload.cols / 2);
    const midR = Math.floor(payload.rows / 2);
    page.drawLine({
      start: { x: tx(ox + midC * cell), y: toPdfY(oy) },
      end: { x: tx(ox + midC * cell), y: toPdfY(oy + gridH) },
      thickness: 1.2,
      color: rgb(0.08, 0.14, 0.22),
    });
    page.drawLine({
      start: { x: tx(ox), y: toPdfY(oy + midR * cell) },
      end: { x: tx(ox + gridW), y: toPdfY(oy + midR * cell) },
      thickness: 1.2,
      color: rgb(0.08, 0.14, 0.22),
    });
    page.drawText('0', {
      x: tx(ox + midC * cell + 3),
      y: toPdfY(oy + midR * cell + 10),
      size: 7,
      font,
      color: rgb(0.1, 0.15, 0.2),
    });

    if (payload.showNumbers) {
      const labelSize = 6.5;
      const labelCol = rgb(0.2, 0.25, 0.33);
      for (let c = 0; c <= payload.cols; c += 2) {
        const val = c - midC;
        if (val === 0) continue;
        const txt = String(val);
        const tw = font.widthOfTextAtSize(txt, labelSize);
        page.drawText(txt, {
          x: tx(ox + c * cell) - tw / 2,
          y: toPdfY(oy + midR * cell + 10),
          size: labelSize,
          font,
          color: labelCol,
        });
      }
      for (let r = 0; r <= payload.rows; r += 2) {
        const val = midR - r;
        if (val === 0) continue;
        const txt = String(val);
        const tw = font.widthOfTextAtSize(txt, labelSize);
        page.drawText(txt, {
          x: tx(ox + midC * cell) - tw - 4,
          y: toPdfY(oy + r * cell + 2.5),
          size: labelSize,
          font,
          color: labelCol,
        });
      }
    }
  }

  // 4. Snapped vector lines
  for (const ln of payload.lines) {
    page.drawLine({
      start: { x: tx(ox + ln.x1 * cell), y: toPdfY(oy + ln.y1 * cell) },
      end: { x: tx(ox + ln.x2 * cell), y: toPdfY(oy + ln.y2 * cell) },
      thickness: Math.max(0.8, ln.width * 0.7),
      color: hexToRgb(ln.color),
    });
  }

  // 5. Freehand strokes
  for (const st of payload.strokes) {
    for (let i = 1; i < st.points.length; i++) {
      const a = st.points[i - 1];
      const b = st.points[i];
      page.drawLine({
        start: { x: tx(ox + a.x * cell), y: toPdfY(oy + a.y * cell) },
        end: { x: tx(ox + b.x * cell), y: toPdfY(oy + b.y * cell) },
        thickness: Math.max(0.8, st.width * 0.7),
        color: hexToRgb(st.color),
      });
    }
  }

  return pdfDoc.save();
}

export { triggerBlobDownload } from './download';
