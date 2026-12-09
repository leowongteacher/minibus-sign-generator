import { CONFIG } from './config.js';

/**
 * 檢查單一字元是否存在於指定字型內（index === 0 代表 .notdef 缺字）。
 *
 * @param {object} font - opentype.Font 實例
 * @param {string} ch - 單一字元
 * @returns {boolean}
 */
export function hasGlyph(font, ch) {
  if (!font || !ch) {
    return false;
  }
  const glyph = font.charToGlyph(ch);
  return Boolean(glyph && glyph.index !== 0);
}

/**
 * 逐字找出字串中所有不在字型內的字元（保留出現順序並去除重複）。
 *
 * @param {object} font - opentype.Font 實例
 * @param {string} text - 待檢查文字
 * @param {{ allowSpace?: boolean }} [options]
 * @returns {string[]}
 */
export function findMissingChars(font, text, options = {}) {
  if (!font || !text) {
    return [];
  }

  const missing = [];
  const seen = new Set();

  for (const ch of Array.from(text)) {
    if (options.allowSpace && ch === ' ') {
      continue;
    }
    if (!hasGlyph(font, ch) && !seen.has(ch)) {
      seen.add(ch);
      missing.push(ch);
    }
  }

  return missing;
}

/**
 * 依版式逐一驗證所有輸入欄位的字元是否皆存在於對應字型中。
 *
 * @param {'A'|'B'|string} layoutId
 * @param {object} state
 * @param {{ enFont: object, zhFont: object }} fonts
 * @param {object} [config]
 * @returns {{ valid: boolean, fields: Record<string, string[]> }}
 */
export function validateSignInput(layoutId, state, fonts, config = CONFIG) {
  const layoutCfg = config.layouts[layoutId] || config.layouts[config.defaultLayout];
  const allowSpace = Boolean(layoutCfg?.english?.allowSpace);

  if (layoutId === 'B') {
    const fields = {
      english: findMissingChars(fonts?.enFont, state?.english || '', { allowSpace }),
      row2: findMissingChars(fonts?.zhFont, state?.row2 || ''),
      row3: findMissingChars(fonts?.zhFont, state?.row3 || ''),
    };
    const valid =
      fields.english.length === 0 &&
      fields.row2.length === 0 &&
      fields.row3.length === 0;
    return { valid, fields };
  }

  const fields = {
    english: findMissingChars(fonts?.enFont, state?.english || '', { allowSpace }),
    left: findMissingChars(fonts?.zhFont, state?.left || ''),
    middle: findMissingChars(fonts?.zhFont, state?.middle || ''),
    right: findMissingChars(fonts?.zhFont, state?.right || ''),
  };

  const valid =
    fields.english.length === 0 &&
    fields.left.length === 0 &&
    fields.middle.length === 0 &&
    fields.right.length === 0;

  return { valid, fields };
}

/**
 * 產生顯示於輸入欄下方的繁體中文缺字提示訊息。
 *
 * @param {string[]} missingChars
 * @returns {string}
 */
export function formatMissingMessage(missingChars) {
  if (!missingChars || missingChars.length === 0) {
    return '';
  }
  return `此字不在字庫內：${missingChars.join('、')}`;
}
