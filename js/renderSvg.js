import { CONFIG } from './config.js';
import { hasGlyph } from './glyphCheck.js';

const REF_FONT_SIZE = 100;

/**
 * 取得顏色鍵對應之色碼。
 */
function resolveColor(colorKey, fallbackKey, colors) {
  return colors[colorKey] || colors[fallbackKey] || '#1A3FBF';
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
 * 組裝單一字形的 <path> 元素字串；若描邊大於 0，則加上同色圓角描邊以模擬油漆筆畫感。
 */
function buildPathElement(pathData, color, strokeWidth, strokeConfig) {
  if (!pathData) {
    return '';
  }
  if (strokeWidth > 0) {
    return (
      `<path d="${pathData}" fill="${color}" stroke="${color}" ` +
      `stroke-width="${strokeWidth.toFixed(3)}" ` +
      `stroke-linejoin="${strokeConfig.linejoin}" stroke-linecap="${strokeConfig.linecap}"/>`
    );
  }
  return `<path d="${pathData}" fill="${color}"/>`;
}

/**
 * 在指定欄位（box）內以字形 bounding box 縮放並置中繪製單一中文字 <path>。
 * 若字元不在字庫內，回傳空字串使該位置留空。
 */
function renderChineseCharInBox(font, ch, box, color, layoutCfg, config, strokeScale) {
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
  const pathData = rawPath.toPathData(config.export.pathDecimals);

  return buildPathElement(pathData, color, effectiveStroke, config.stroke);
}

/**
 * 共用上方英文列繪製：均勻分佈於左右留邊內並置中。
 * 版式 A 固定 scaleX；版式 B 支援空白間隔及放不下時自動橫向壓縮（至 minScaleX）。
 */
function renderEnglishRow(enFont, text, color, eng, config, strokeScale) {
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
      const el = buildPathElement(
        rawPath.toPathData(config.export.pathDecimals),
        color,
        effectiveStroke,
        config.stroke
      );
      if (el) elements.push(el);
    }
    return elements;
  }

  const totalScaledW = totalRawW * ratioX * scaleY;
  const rawGap = (availW - totalScaledW) / (slots.length - 1);
  const gap = Math.min(rawGap, eng.maxGap ?? Infinity);
  const rowWidth = totalScaledW + gap * (slots.length - 1);
  let cursorX = (config.plate.width - rowWidth) / 2;

  for (const slot of slots) {
    const scaleX = scaleY * ratioX;
    const scaledW = slot.rawW * scaleX;
    if (!slot.isSpace && slot.valid) {
      const originX = cursorX - slot.bbox.x1 * scaleX;
      const rawPath = enFont.getPath(slot.ch, 0, 0, REF_FONT_SIZE);
      bakePathTransform(rawPath, scaleX, scaleY, originX, originY);
      const el = buildPathElement(
        rawPath.toPathData(config.export.pathDecimals),
        color,
        effectiveStroke,
        config.stroke
      );
      if (el) elements.push(el);
    }
    cursorX += scaledW + gap;
  }

  return elements;
}

/**
 * 版式 A 渲染函式（上英＋左中右三欄中文）。
 */
function renderLayoutA(state, fonts, layoutCfg, config, strokeScale) {
  const colors = state?.colors || {};
  const enColor = resolveColor(colors.english, layoutCfg.english.defaultColor, config.colors);
  const leftColor = resolveColor(colors.left, layoutCfg.chinese.left.defaultColor, config.colors);
  const middleColor = resolveColor(colors.middle, layoutCfg.chinese.middle.defaultColor, config.colors);
  const rightColor = resolveColor(colors.right, layoutCfg.chinese.right.defaultColor, config.colors);

  const elements = [];

  if (fonts?.enFont) {
    elements.push(...renderEnglishRow(fonts.enFont, state?.english || '', enColor, layoutCfg.english, config, strokeScale));
  }

  if (fonts?.zhFont) {
    const leftChars = Array.from(state?.left || '');
    const middleChars = Array.from(state?.middle || '');
    const rightChars = Array.from(state?.right || '');

    const leftEl = renderChineseCharInBox(
      fonts.zhFont,
      leftChars[0],
      layoutCfg.chinese.left,
      leftColor,
      layoutCfg,
      config,
      strokeScale
    );
    if (leftEl) elements.push(leftEl);

    const middleBoxes =
      layoutCfg.chinese.middle.layouts?.[middleChars.length]?.boxes ||
      layoutCfg.chinese.middle.boxes ||
      [];
    middleBoxes.forEach((box, idx) => {
      const el = renderChineseCharInBox(
        fonts.zhFont,
        middleChars[idx],
        box,
        middleColor,
        layoutCfg,
        config,
        strokeScale
      );
      if (el) elements.push(el);
    });

    const rightEl = renderChineseCharInBox(
      fonts.zhFont,
      rightChars[0],
      layoutCfg.chinese.right,
      rightColor,
      layoutCfg,
      config,
      strokeScale
    );
    if (rightEl) elements.push(rightEl);
  }

  return elements;
}

/**
 * 繪製版式 B 第 2、3 層中文：兩行共用同一字體大小、字高與行高，字數 > 3 自動縮小，每行均勻置中。
 */
function renderLayoutBChineseRows(zhFont, state, layoutCfg, config, strokeScale) {
  const zh = layoutCfg.chinese;
  const colors = state?.colors || {};
  const row2Color = resolveColor(colors.row2, zh.row2DefaultColor, config.colors);
  const row3Color = resolveColor(colors.row3, zh.row3DefaultColor, config.colors);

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

  const drawRow = (items, rowY, color) => {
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
      const el = buildPathElement(
        item.rawPath.toPathData(config.export.pathDecimals),
        color,
        effectiveStroke,
        config.stroke
      );
      if (el) elements.push(el);
    });
  };

  drawRow(row2Items, zh.row2Y, row2Color);
  drawRow(row3Items, zh.row3Y, row3Color);

  return elements;
}

/**
 * 版式 B 渲染函式（第 1 層英文＋第 2、3 層橫排中文）。
 */
function renderLayoutB(state, fonts, layoutCfg, config, strokeScale) {
  const colors = state?.colors || {};
  const enColor = resolveColor(colors.english, layoutCfg.english.defaultColor, config.colors);
  const elements = [];

  if (fonts?.enFont) {
    elements.push(...renderEnglishRow(fonts.enFont, state?.english || '', enColor, layoutCfg.english, config, strokeScale));
  }

  if (fonts?.zhFont) {
    elements.push(...renderLayoutBChineseRows(fonts.zhFont, state, layoutCfg, config, strokeScale));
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
 * @returns {string}
 */
export function renderSignSvg(layoutId, state, fonts, config = CONFIG) {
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

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${config.plate.width}mm" height="${config.plate.height}mm" viewBox="0 0 ${config.plate.width} ${config.plate.height}">`,
    `  ${buildBorderRect(config)}`,
    ...contentElements.map((el) => `  ${el}`),
    '</svg>',
    '',
  ].join('\n');
}
