import { CONFIG } from './config.js';
import { hasGlyph } from './glyphCheck.js';

const REF_FONT_SIZE = 100;
const CLIPPER_SCALE = 1000;
const FLATTEN_TOLERANCE_MM = 0.02;
const CAD_CLEAN_TOLERANCE_MM = 0.015;
const MIN_HOLE_AREA_MM2 = 0.06;
const MIN_HOLE_SPAN_MM = 0.18;
const MIN_OUTER_AREA_MM2 = 0.01;

/**
 * 取得顏色鍵對應之標準色鍵（'red' 或 'blue'）。
 */
function resolveColorKey(colorKey, fallbackKey, colors) {
  if (colorKey && colors[colorKey]) return colorKey;
  if (fallbackKey && colors[fallbackKey]) return fallbackKey;
  return 'blue';
}

/**
 * 取得顏色鍵對應之色碼。
 */
function resolveColor(colorKey, fallbackKey, colors) {
  return colors[resolveColorKey(colorKey, fallbackKey, colors)] || '#1A3FBF';
}

/**
 * 產生白色圓角底與深藍黑邊框 SVG <rect> 元素。
 */
function buildBorderRect(config) {
  const b = config.border;
  return (
    `<rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" ` +
    `rx="${b.rx}" ry="${b.ry}" fill="${config.plate.background}" ` +
    `stroke="${b.stroke}" stroke-width="${b.strokeWidth}"/>`
  );
}

/**
 * 直接將水平／垂直縮放與平移套用至 opentype.Path 的所有指令座標（不依賴 SVG transform）。
 */
function bakePathTransform(path, scaleX, scaleY, offsetX, offsetY) {
  for (const cmd of path.commands) {
    if ('x' in cmd && cmd.x !== undefined) {
      cmd.x = cmd.x * scaleX + offsetX;
    }
    if ('y' in cmd && cmd.y !== undefined) {
      cmd.y = cmd.y * scaleY + offsetY;
    }
    if ('x1' in cmd && cmd.x1 !== undefined) {
      cmd.x1 = cmd.x1 * scaleX + offsetX;
    }
    if ('y1' in cmd && cmd.y1 !== undefined) {
      cmd.y1 = cmd.y1 * scaleY + offsetY;
    }
    if ('x2' in cmd && cmd.x2 !== undefined) {
      cmd.x2 = cmd.x2 * scaleX + offsetX;
    }
    if ('y2' in cmd && cmd.y2 !== undefined) {
      cmd.y2 = cmd.y2 * scaleY + offsetY;
    }
  }
  return path;
}

/**
 * 計算點到線段的最短距離（用於 Bézier 曲線平坦度判斷）。
 */
function pointToSegmentDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-12) {
    return Math.hypot(px - ax, py - ay);
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function flattenQuad(x0, y0, x1, y1, x2, y2, tol, out, depth = 0) {
  if (depth >= 6 || pointToSegmentDist(x1, y1, x0, y0, x2, y2) <= tol) {
    out.push({ x: x2, y: y2 });
    return;
  }
  const x01 = (x0 + x1) / 2;
  const y01 = (y0 + y1) / 2;
  const x12 = (x1 + x2) / 2;
  const y12 = (y1 + y2) / 2;
  const x012 = (x01 + x12) / 2;
  const y012 = (y01 + y12) / 2;
  flattenQuad(x0, y0, x01, y01, x012, y012, tol, out, depth + 1);
  flattenQuad(x012, y012, x12, y12, x2, y2, tol, out, depth + 1);
}

function flattenCubic(x0, y0, x1, y1, x2, y2, x3, y3, tol, out, depth = 0) {
  const d1 = pointToSegmentDist(x1, y1, x0, y0, x3, y3);
  const d2 = pointToSegmentDist(x2, y2, x0, y0, x3, y3);
  if (depth >= 6 || Math.max(d1, d2) <= tol) {
    out.push({ x: x3, y: y3 });
    return;
  }
  const x01 = (x0 + x1) / 2;
  const y01 = (y0 + y1) / 2;
  const x12 = (x1 + x2) / 2;
  const y12 = (y1 + y2) / 2;
  const x23 = (x2 + x3) / 2;
  const y23 = (y2 + y3) / 2;
  const x012 = (x01 + x12) / 2;
  const y012 = (y01 + y12) / 2;
  const x123 = (x12 + x23) / 2;
  const y123 = (y12 + y23) / 2;
  const x0123 = (x012 + x123) / 2;
  const y0123 = (y012 + y123) / 2;
  flattenCubic(x0, y0, x01, y01, x012, y012, x0123, y0123, tol, out, depth + 1);
  flattenCubic(x0123, y0123, x123, y123, x23, y23, x3, y3, tol, out, depth + 1);
}

/**
 * 將 opentype.Path（含 M/L/Q/C/Z）平坦化為閉合多邊形陣列（單位：mm）。
 */
function flattenPathToPolygons(rawPath, tol = FLATTEN_TOLERANCE_MM) {
  const polygons = [];
  let current = [];
  let cx = 0;
  let cy = 0;

  const flushContour = () => {
    if (current.length >= 3) {
      polygons.push(current);
    }
    current = [];
  };

  for (const cmd of rawPath.commands) {
    if (cmd.type === 'M') {
      flushContour();
      cx = cmd.x;
      cy = cmd.y;
      current.push({ x: cx, y: cy });
    } else if (cmd.type === 'L') {
      cx = cmd.x;
      cy = cmd.y;
      current.push({ x: cx, y: cy });
    } else if (cmd.type === 'Q') {
      flattenQuad(cx, cy, cmd.x1, cmd.y1, cmd.x, cmd.y, tol, current);
      cx = cmd.x;
      cy = cmd.y;
    } else if (cmd.type === 'C') {
      flattenCubic(cx, cy, cmd.x1, cmd.y1, cmd.x2, cmd.y2, cmd.x, cmd.y, tol, current);
      cx = cmd.x;
      cy = cmd.y;
    } else if (cmd.type === 'Z') {
      flushContour();
    }
  }
  flushContour();
  return polygons;
}

/**
 * 使用 ClipperLib 將字形路徑清理、簡化並依需求向外擴張（strokeWidth / 2），
 * 回傳單位為 (mm * CLIPPER_SCALE) 的純填色閉合多邊形陣列。
 */
function buildGlyphPolygons(rawPath, strokeWidth) {
  const ClipperLib = globalThis.ClipperLib;
  if (!ClipperLib || !rawPath) {
    return null;
  }

  const polygons = flattenPathToPolygons(rawPath);
  if (polygons.length === 0) {
    return null;
  }

  const scaledPaths = polygons.map((poly) =>
    poly.map((pt) => ({
      X: Math.round(pt.x * CLIPPER_SCALE),
      Y: Math.round(pt.y * CLIPPER_SCALE),
    }))
  );

  const cleaned = ClipperLib.Clipper.CleanPolygons(scaledPaths, 0.005 * CLIPPER_SCALE);
  const simplified = ClipperLib.Clipper.SimplifyPolygons(cleaned, ClipperLib.PolyFillType.pftNonZero);
  if (!simplified || simplified.length === 0) {
    return null;
  }

  let candidatePaths = simplified;
  if (strokeWidth > 0) {
    const co = new ClipperLib.ClipperOffset(2.0, FLATTEN_TOLERANCE_MM * CLIPPER_SCALE);
    co.AddPaths(simplified, ClipperLib.JoinType.jtRound, ClipperLib.EndType.etClosedPolygon);
    const solution = new ClipperLib.Paths();
    co.Execute(solution, (strokeWidth / 2) * CLIPPER_SCALE);
    if (!solution || solution.length === 0) {
      return null;
    }
    candidatePaths = solution;
  }

  // 簡化微線段並過濾因高倍率描邊擠壓產生的極細內孔／碎點，避免 CAD（如 Onshape）或 3D 網格匯入破面
  const cleanedSolution = ClipperLib.Clipper.CleanPolygons(candidatePaths, CAD_CLEAN_TOLERANCE_MM * CLIPPER_SCALE);
  const validPolys = cleanedSolution.filter((poly) => {
    if (poly.length < 3) return false;
    const areaMm2 = ClipperLib.Clipper.Area(poly) / (CLIPPER_SCALE * CLIPPER_SCALE);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pt of poly) {
      if (pt.X < minX) minX = pt.X;
      if (pt.X > maxX) maxX = pt.X;
      if (pt.Y < minY) minY = pt.Y;
      if (pt.Y > maxY) maxY = pt.Y;
    }
    const spanMm = Math.min(maxX - minX, maxY - minY) / CLIPPER_SCALE;
    if (areaMm2 < 0) {
      return Math.abs(areaMm2) >= MIN_HOLE_AREA_MM2 && spanMm >= MIN_HOLE_SPAN_MM;
    }
    return areaMm2 >= MIN_OUTER_AREA_MM2 && spanMm >= 0.05;
  });

  return validPolys.length > 0 ? validPolys : null;
}

/**
 * 使用 ClipperLib 將字形路徑向外擴張（strokeWidth / 2）並聯集，回傳純填色 SVG path 資料。
 * 讓匯出的 SVG 無需依賴 stroke-width，轉存 DXF 匯入 CAD（如 Onshape）時仍保有完整粗細。
 */
function bakeStrokeToPathData(rawPath, strokeWidth, decimals) {
  if (strokeWidth <= 0) {
    return null;
  }
  const validPolys = buildGlyphPolygons(rawPath, strokeWidth);
  if (!validPolys) {
    return null;
  }

  return validPolys
    .map((poly) => {
      const first = poly[0];
      const parts = [`M${(first.X / CLIPPER_SCALE).toFixed(decimals)} ${(first.Y / CLIPPER_SCALE).toFixed(decimals)}`];
      for (let i = 1; i < poly.length; i += 1) {
        const pt = poly[i];
        parts.push(`L${(pt.X / CLIPPER_SCALE).toFixed(decimals)} ${(pt.Y / CLIPPER_SCALE).toFixed(decimals)}`);
      }
      parts.push('Z');
      return parts.join(' ');
    })
    .join(' ');
}

/**
 * 組裝單一字形的 <path> 元素字串；若描邊大於 0，優先透過 ClipperLib 烘焙為純外框填色路徑。
 */
function buildPathElement(rawPath, color, strokeWidth, config) {
  if (!rawPath) {
    return '';
  }

  const decimals = config.export.pathDecimals;
  if (strokeWidth > 0) {
    const bakedPathData = bakeStrokeToPathData(rawPath, strokeWidth, decimals);
    if (bakedPathData) {
      return `<path d="${bakedPathData}" fill="${color}"/>`;
    }
    const fallbackData = rawPath.toPathData(decimals);
    if (!fallbackData) return '';
    return (
      `<path d="${fallbackData}" fill="${color}" stroke="${color}" ` +
      `stroke-width="${strokeWidth.toFixed(3)}" ` +
      `stroke-linejoin="${config.stroke.linejoin}" stroke-linecap="${config.stroke.linecap}"/>`
    );
  }

  const pathData = rawPath.toPathData(decimals);
  return pathData ? `<path d="${pathData}" fill="${color}"/>` : '';
}

/**
 * 處理單一字形輸出：若有提供 collector 則直接傳遞原始路徑與色鍵，否則回傳 SVG <path> 字串。
 */
function emitGlyphElement(rawPath, colorKey, colorHex, strokeWidth, config, collector) {
  if (collector) {
    collector(rawPath, colorKey, strokeWidth);
    return '';
  }
  return buildPathElement(rawPath, colorHex, strokeWidth, config);
}

/**
 * 在指定欄位（box）內以字形 bounding box 縮放並置中繪製單一中文字 <path>。
 * 若字元不在字庫內，回傳空字串使該位置留空。
 */
function renderChineseCharInBox(font, ch, box, colorKey, colorHex, layoutCfg, config, strokeScale, collector) {
  if (!ch || !hasGlyph(font, ch)) {
    return '';
  }

  const rawPath = font.getPath(ch, 0, 0, REF_FONT_SIZE);
  const bbox = rawPath.getBoundingBox();
  const bw = bbox.x2 - bbox.x1;
  const bh = bbox.y2 - bbox.y1;

  if (bw <= 0 || bh <= 0) {
    return '';
  }

  const effectiveStroke = Math.max(0, (box.strokeWidth || 0) * strokeScale);
  const innerW = Math.max(1, box.width - effectiveStroke);
  const innerH = Math.max(1, box.height - effectiveStroke);

  const ratioX = box.scaleX || 1;
  const maxScale = Math.max(innerW, innerH) / (REF_FONT_SIZE * layoutCfg.chinese.maxScaleFactor);
  const scaleY = Math.min(innerW / (bw * ratioX), innerH / bh, maxScale);
  const scaleX = scaleY * ratioX;

  const boxCenterX = box.x + box.width / 2;
  const boxCenterY = box.y + box.height / 2;
  const originX = boxCenterX - ((bbox.x1 + bbox.x2) / 2) * scaleX;
  const originY = boxCenterY - ((bbox.y1 + bbox.y2) / 2) * scaleY;

  bakePathTransform(rawPath, scaleX, scaleY, originX, originY);

  return emitGlyphElement(rawPath, colorKey, colorHex, effectiveStroke, config, collector);
}

/**
 * 共用上方英文列繪製：均勻分佈於左右留邊內並置中。
 * 版式 A 固定 scaleX；版式 B 支援空白間隔及放不下時自動橫向壓縮（至 minScaleX）。
 */
function renderEnglishRow(
  enFont,
  text,
  colorKey,
  colorHex,
  eng,
  config,
  strokeScale,
  spacingScale = config.englishSpacing.defaultScale,
  collector = null
) {
  const chars = Array.from(text || '');
  if (chars.length === 0 || !enFont) {
    return [];
  }

  const effectiveStroke = Math.max(0, (eng.strokeWidth || 0) * strokeScale);
  const availW = Math.max(1, config.plate.width - 2 * eng.marginX - effectiveStroke);
  const availH = Math.max(1, eng.height - effectiveStroke);
  const effectiveMinGap = Math.max(eng.minGap || 0.45, effectiveStroke * 0.9 + 0.15);

  const refBbox = enFont.getPath('H', 0, 0, REF_FONT_SIZE).getBoundingBox();
  const refW = Math.max(1, refBbox.x2 - refBbox.x1);
  const refH = Math.max(1, refBbox.y2 - refBbox.y1);

  let unionY1 = refBbox.y1;
  let unionY2 = refBbox.y2;

  const slots = chars.map((ch) => {
    if (eng.allowSpace && ch === ' ') {
      return {
        ch,
        isSpace: true,
        valid: true,
        bbox: null,
        rawW: refW * (eng.spaceWidthRatio ?? 0.35),
      };
    }

    if (!hasGlyph(enFont, ch)) {
      return { ch, isSpace: false, valid: false, bbox: null, rawW: refW * 0.85 };
    }

    const bbox = enFont.getPath(ch, 0, 0, REF_FONT_SIZE).getBoundingBox();
    const w = bbox.x2 - bbox.x1;
    const h = bbox.y2 - bbox.y1;

    if (w <= 0 || h <= 0) {
      return { ch, isSpace: false, valid: false, bbox: null, rawW: refW * 0.6 };
    }

    unionY1 = Math.min(unionY1, bbox.y1);
    unionY2 = Math.max(unionY2, bbox.y2);

    return { ch, isSpace: false, valid: true, bbox, rawW: w };
  });

  const totalH = Math.max(refH, unionY2 - unionY1);
  let scaleY = availH / totalH;
  let ratioX = eng.scaleX || 1;
  const minRatioX = typeof eng.minScaleX === 'number' ? eng.minScaleX : ratioX;
  const totalRawW = slots.reduce((sum, slot) => sum + slot.rawW, 0);

  if (slots.length > 1) {
    const neededW = totalRawW * ratioX * scaleY + (slots.length - 1) * effectiveMinGap;
    if (neededW > availW) {
      const remainingW = Math.max(1, availW - (slots.length - 1) * effectiveMinGap);
      const fitRatioX = remainingW / (totalRawW * scaleY);
      if (fitRatioX >= minRatioX) {
        ratioX = fitRatioX;
      } else {
        ratioX = minRatioX;
        scaleY = Math.min(scaleY, remainingW / (totalRawW * ratioX));
      }
    }
  } else if (totalRawW * ratioX * scaleY > availW) {
    const fitRatioX = availW / (totalRawW * scaleY);
    if (fitRatioX >= minRatioX) {
      ratioX = fitRatioX;
    } else {
      ratioX = minRatioX;
      scaleY = Math.min(scaleY, availW / (totalRawW * ratioX));
    }
  }

  const originY = eng.y + eng.height / 2 - ((unionY1 + unionY2) / 2) * scaleY;
  const elements = [];

  if (slots.length === 1) {
    const slot = slots[0];
    if (!slot.isSpace && slot.valid) {
      const scaleX = scaleY * ratioX;
      const scaledW = slot.rawW * scaleX;
      const targetLeft = (config.plate.width - scaledW) / 2;
      const originX = targetLeft - slot.bbox.x1 * scaleX;
      const rawPath = enFont.getPath(slot.ch, 0, 0, REF_FONT_SIZE);
      bakePathTransform(rawPath, scaleX, scaleY, originX, originY);
      const el = emitGlyphElement(rawPath, colorKey, colorHex, effectiveStroke, config, collector);
      if (el) elements.push(el);
    }
    return elements;
  }

  const totalScaledW = totalRawW * ratioX * scaleY;
  const rawGap = (availW - totalScaledW) / (slots.length - 1);
  const baseGap = Math.min(rawGap, eng.maxGap ?? Infinity);
  const safeSpacingScale =
    typeof spacingScale === 'number' && !Number.isNaN(spacingScale)
      ? Math.max(0, spacingScale)
      : config.englishSpacing.defaultScale;

  let gap = baseGap;
  if (safeSpacingScale < 1) {
    gap = effectiveMinGap + Math.max(0, baseGap - effectiveMinGap) * safeSpacingScale;
  } else if (safeSpacingScale > 1) {
    const wideMarginX = Math.min(eng.marginX, 2.2);
    const wideAvailW = Math.max(availW, config.plate.width - 2 * wideMarginX - effectiveStroke);
    const maxWideGap = Math.max(baseGap, (wideAvailW - totalScaledW) / (slots.length - 1));
    gap = baseGap + (maxWideGap - baseGap) * Math.min(1, safeSpacingScale - 1);
  }

  const rowWidth = totalScaledW + gap * (slots.length - 1);
  let cursorX = (config.plate.width - rowWidth) / 2;

  for (const slot of slots) {
    const scaleX = scaleY * ratioX;
    const scaledW = slot.rawW * scaleX;
    if (!slot.isSpace && slot.valid) {
      const originX = cursorX - slot.bbox.x1 * scaleX;
      const rawPath = enFont.getPath(slot.ch, 0, 0, REF_FONT_SIZE);
      bakePathTransform(rawPath, scaleX, scaleY, originX, originY);
      const el = emitGlyphElement(rawPath, colorKey, colorHex, effectiveStroke, config, collector);
      if (el) elements.push(el);
    }
    cursorX += scaledW + gap;
  }

  return elements;
}

/**
 * 計算無英文時將指定欄位群組移至牌面垂直置中所需的 Y 軸位移量。
 */
function computeVerticalCenterOffset(boxes, plateHeight) {
  if (!boxes || boxes.length === 0) {
    return 0;
  }
  const minY = Math.min(...boxes.map((b) => b.y));
  const maxY = Math.max(...boxes.map((b) => b.y + b.height));
  return plateHeight / 2 - (minY + maxY) / 2;
}

/**
 * 判斷英文欄位是否已輸入可見內容。
 */
function hasEnglishText(state) {
  return (state?.english || '').trim().length > 0;
}

/**
 * 版式 A 渲染函式（上英＋左中右三欄中文）。
 */
function renderLayoutA(state, fonts, layoutCfg, config, strokeScale, collector = null) {
  const colors = state?.colors || {};
  const enKey = resolveColorKey(colors.english, layoutCfg.english.defaultColor, config.colors);
  const leftKey = resolveColorKey(colors.left, layoutCfg.chinese.left.defaultColor, config.colors);
  const middleKey = resolveColorKey(colors.middle, layoutCfg.chinese.middle.defaultColor, config.colors);
  const rightKey = resolveColorKey(colors.right, layoutCfg.chinese.right.defaultColor, config.colors);

  const enColor = resolveColor(enKey, layoutCfg.english.defaultColor, config.colors);
  const leftColor = resolveColor(leftKey, layoutCfg.chinese.left.defaultColor, config.colors);
  const middleColor = resolveColor(middleKey, layoutCfg.chinese.middle.defaultColor, config.colors);
  const rightColor = resolveColor(rightKey, layoutCfg.chinese.right.defaultColor, config.colors);

  const elements = [];
  const showEnglish = hasEnglishText(state);

  if (fonts?.enFont && showEnglish) {
    elements.push(
      ...renderEnglishRow(
        fonts.enFont,
        state?.english || '',
        enKey,
        enColor,
        layoutCfg.english,
        config,
        strokeScale,
        state?.englishSpacingScale,
        collector
      )
    );
  }

  if (fonts?.zhFont) {
    const leftChars = Array.from(state?.left || '');
    const middleChars = Array.from(state?.middle || '');
    const rightChars = Array.from(state?.right || '');
    const middleBoxes =
      layoutCfg.chinese.middle.layouts?.[middleChars.length]?.boxes ||
      layoutCfg.chinese.middle.boxes ||
      [];

    let offsetY = 0;
    if (!showEnglish) {
      const activeBoxes = [];
      if (leftChars.length > 0) activeBoxes.push(layoutCfg.chinese.left);
      if (middleChars.length > 0) activeBoxes.push(...middleBoxes);
      if (rightChars.length > 0) activeBoxes.push(layoutCfg.chinese.right);
      offsetY = computeVerticalCenterOffset(activeBoxes, config.plate.height);
    }

    const shiftBox = (box) => (offsetY !== 0 ? { ...box, y: box.y + offsetY } : box);

    const leftEl = renderChineseCharInBox(
      fonts.zhFont,
      leftChars[0],
      shiftBox(layoutCfg.chinese.left),
      leftKey,
      leftColor,
      layoutCfg,
      config,
      strokeScale,
      collector
    );
    if (leftEl) elements.push(leftEl);

    middleBoxes.forEach((box, idx) => {
      const el = renderChineseCharInBox(
        fonts.zhFont,
        middleChars[idx],
        shiftBox(box),
        middleKey,
        middleColor,
        layoutCfg,
        config,
        strokeScale,
        collector
      );
      if (el) elements.push(el);
    });

    const rightEl = renderChineseCharInBox(
      fonts.zhFont,
      rightChars[0],
      shiftBox(layoutCfg.chinese.right),
      rightKey,
      rightColor,
      layoutCfg,
      config,
      strokeScale,
      collector
    );
    if (rightEl) elements.push(rightEl);
  }

  return elements;
}

/**
 * 繪製版式 B 第 2、3 層中文：兩行共用同一字體大小、字高與行高，字數 > 3 自動縮小，每行均勻置中。
 */
function renderLayoutBChineseRows(zhFont, state, layoutCfg, config, strokeScale, collector = null) {
  const zh = layoutCfg.chinese;
  const colors = state?.colors || {};
  const row2Key = resolveColorKey(colors.row2, zh.row2DefaultColor, config.colors);
  const row3Key = resolveColorKey(colors.row3, zh.row3DefaultColor, config.colors);
  const row2Color = resolveColor(row2Key, zh.row2DefaultColor, config.colors);
  const row3Color = resolveColor(row3Key, zh.row3DefaultColor, config.colors);

  const row2Chars = Array.from(state?.row2 || '');
  const row3Chars = Array.from(state?.row3 || '');
  const maxCount = Math.max(row2Chars.length, row3Chars.length);

  if (maxCount === 0) {
    return [];
  }

  const availW = config.plate.width - 2 * zh.marginX;
  const charSize =
    maxCount <= 3
      ? zh.maxSize
      : Math.min(zh.maxSize, (availW - (maxCount - 1) * zh.minGap) / maxCount);

  const effectiveStroke = Math.max(0, (zh.strokeWidth || 0) * (charSize / zh.maxSize) * strokeScale);
  const innerSize = Math.max(1, charSize - effectiveStroke);
  const innerRowH = Math.max(1, zh.rowHeight - effectiveStroke);

  // 掃描兩行所有有效字形，確保兩行字高一致且不會因筆畫高寬差異超出欄位
  let maxGlyphW = zh.refGlyphUnits || 92;
  let maxGlyphH = zh.refGlyphUnits || 92;

  const measureRow = (chars) =>
    chars.map((ch) => {
      if (!ch || !hasGlyph(zhFont, ch)) {
        return { ch, valid: false, bbox: null };
      }
      const rawPath = zhFont.getPath(ch, 0, 0, REF_FONT_SIZE);
      const bbox = rawPath.getBoundingBox();
      const w = bbox.x2 - bbox.x1;
      const h = bbox.y2 - bbox.y1;
      if (w <= 0 || h <= 0) {
        return { ch, valid: false, bbox: null };
      }
      maxGlyphW = Math.max(maxGlyphW, w);
      maxGlyphH = Math.max(maxGlyphH, h);
      return { ch, valid: true, bbox, rawPath };
    });

  const row2Items = measureRow(row2Chars);
  const row3Items = measureRow(row3Chars);

  const ratioX = zh.scaleX || 1;
  const sharedScaleY = Math.min(innerRowH / maxGlyphH, innerSize / maxGlyphH, innerSize / (maxGlyphW * ratioX));
  const sharedScaleX = sharedScaleY * ratioX;

  const elements = [];

  const drawRow = (items, rowY, colorKey, colorHex) => {
    const n = items.length;
    if (n === 0) return;

    const cellW = charSize;
    const rowCenterY = rowY + zh.rowHeight / 2;
    const gap = n > 1 ? (availW - n * cellW) / (n - 1) : 0;

    items.forEach((item, idx) => {
      if (!item.valid) {
        return; // 缺字位置留空，不影響其他字位置
      }

      const cellCenterX =
        n === 1
          ? config.plate.width / 2
          : zh.marginX + idx * (cellW + gap) + cellW / 2;

      const originX = cellCenterX - ((item.bbox.x1 + item.bbox.x2) / 2) * sharedScaleX;
      const originY = rowCenterY - ((item.bbox.y1 + item.bbox.y2) / 2) * sharedScaleY;

      bakePathTransform(item.rawPath, sharedScaleX, sharedScaleY, originX, originY);
      const el = emitGlyphElement(item.rawPath, colorKey, colorHex, effectiveStroke, config, collector);
      if (el) elements.push(el);
    });
  };

  const showEnglish = hasEnglishText(state);
  let offsetY = 0;
  if (!showEnglish) {
    const activeBoxes = [];
    if (row2Chars.length > 0) activeBoxes.push({ y: zh.row2Y, height: zh.rowHeight });
    if (row3Chars.length > 0) activeBoxes.push({ y: zh.row3Y, height: zh.rowHeight });
    offsetY = computeVerticalCenterOffset(activeBoxes, config.plate.height);
  }

  drawRow(row2Items, zh.row2Y + offsetY, row2Key, row2Color);
  drawRow(row3Items, zh.row3Y + offsetY, row3Key, row3Color);

  return elements;
}

/**
 * 版式 B 渲染函式（第 1 層英文＋第 2、3 層橫排中文）。
 */
function renderLayoutB(state, fonts, layoutCfg, config, strokeScale, collector = null) {
  const colors = state?.colors || {};
  const enKey = resolveColorKey(colors.english, layoutCfg.english.defaultColor, config.colors);
  const enColor = resolveColor(enKey, layoutCfg.english.defaultColor, config.colors);
  const elements = [];

  if (fonts?.enFont && hasEnglishText(state)) {
    elements.push(
      ...renderEnglishRow(
        fonts.enFont,
        state?.english || '',
        enKey,
        enColor,
        layoutCfg.english,
        config,
        strokeScale,
        state?.englishSpacingScale,
        collector
      )
    );
  }

  if (fonts?.zhFont) {
    elements.push(...renderLayoutBChineseRows(fonts.zhFont, state, layoutCfg, config, strokeScale, collector));
  }

  return elements;
}

// 版式渲染函式註冊表：新增版式只需在 config.js 加設定並在此註冊對應 render 函式
const LAYOUT_RENDERERS = {
  A: renderLayoutA,
  B: renderLayoutB,
};

/**
 * 僅繪製牌面外框 SVG（用於字型載入期間顯示，避免畫面空白）。
 *
 * @param {object} [config]
 * @returns {string}
 */
export function renderPlateFrameSvg(config = CONFIG) {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${config.plate.width}mm" height="${config.plate.height}mm" viewBox="0 0 ${config.plate.width} ${config.plate.height}">`,
    `  ${buildBorderRect(config)}`,
    '</svg>',
    '',
  ].join('\n');
}

/**
 * 依指定版式將小巴牌狀態渲染為純向量 <path> SVG 字串（不包含任何 <text> 標籤）。
 *
 * @param {'A'|'B'|string} layoutId
 * @param {object} state
 * @param {{ enFont: object, zhFont: object } | null} fonts
 * @param {object} [config]
 * @param {{ includeFrame?: boolean }} [options]
 * @returns {string}
 */
export function renderSignSvg(layoutId, state, fonts, config = CONFIG, options = {}) {
  const { includeFrame = true } = options;
  if (!fonts) {
    return renderPlateFrameSvg(config);
  }

  const activeId = config.layouts[layoutId] ? layoutId : config.defaultLayout;
  const layoutCfg = config.layouts[activeId];
  const renderer = LAYOUT_RENDERERS[activeId] || LAYOUT_RENDERERS[config.defaultLayout];

  const rawStrokeScale =
    typeof state?.strokeScale === 'number' && !Number.isNaN(state.strokeScale)
      ? state.strokeScale
      : config.stroke.defaultScale;
  const strokeScale = Math.max(0, rawStrokeScale);

  const contentElements = renderer(state, fonts, layoutCfg, config, strokeScale);
  const frameLines = includeFrame ? [`  ${buildBorderRect(config)}`] : [];

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${config.plate.width}mm" height="${config.plate.height}mm" viewBox="0 0 ${config.plate.width} ${config.plate.height}">`,
    ...frameLines,
    ...contentElements.map((el) => `  ${el}`),
    '</svg>',
    '',
  ].join('\n');
}

/**
 * 依指定版式產生依顏色分組（red / blue）的 2D 封閉多邊形集合，供 3D 鎖匙扣幾何建構使用。
 *
 * @param {'A'|'B'|string} layoutId
 * @param {object} state
 * @param {{ enFont: object, zhFont: object } | null} fonts
 * @param {object} [config]
 * @returns {{ plateWidth: number, plateHeight: number, cornerRadius: number, clipperScale: number, colors: { red: Array, blue: Array } }}
 */
export function buildSignPolygons(layoutId, state, fonts, config = CONFIG) {
  const buckets = {
    red: [],
    blue: [],
  };

  if (!fonts) {
    return {
      plateWidth: config.plate.width,
      plateHeight: config.plate.height,
      cornerRadius: config.border.rx,
      clipperScale: CLIPPER_SCALE,
      colors: buckets,
    };
  }

  const activeId = config.layouts[layoutId] ? layoutId : config.defaultLayout;
  const layoutCfg = config.layouts[activeId];
  const renderer = LAYOUT_RENDERERS[activeId] || LAYOUT_RENDERERS[config.defaultLayout];

  const rawStrokeScale =
    typeof state?.strokeScale === 'number' && !Number.isNaN(state.strokeScale)
      ? state.strokeScale
      : config.stroke.defaultScale;
  const strokeScale = Math.max(0, rawStrokeScale);

  const collector = (rawPath, colorKey, effectiveStroke) => {
    const polys = buildGlyphPolygons(rawPath, effectiveStroke);
    if (!polys || polys.length === 0) return;
    const targetKey = colorKey === 'red' ? 'red' : 'blue';
    for (const poly of polys) {
      buckets[targetKey].push(poly);
    }
  };

  renderer(state, fonts, layoutCfg, config, strokeScale, collector);

  return {
    plateWidth: config.plate.width,
    plateHeight: config.plate.height,
    cornerRadius: config.border.rx,
    clipperScale: CLIPPER_SCALE,
    colors: buckets,
  };
}
