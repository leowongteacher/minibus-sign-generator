import { CONFIG } from './config.js';
import { loadAllFonts } from './fontLoader.js';
import { validateSignInput, formatMissingMessage } from './glyphCheck.js';
import { renderSignSvg, renderPlateFrameSvg } from './renderSvg.js';
import { downloadSvg, downloadPng, copyPngToClipboard } from './download.js';

/**
 * 內建 8 組香港特色金句靈感範本（點擊即套用至對應版式與配色）。
 */
const HK_PRESETS = [
  {
    id: 'blmcss',
    icon: '🏫',
    label: '我愛呂中',
    layoutId: 'A',
    english: 'BLMCSS',
    left: '我',
    middle: '呂中',
    right: '愛',
    colors: { english: 'blue', left: 'red', middle: 'blue', right: 'red' },
  },
  {
    id: 'stop-please',
    icon: '🚐',
    label: '有落唔該',
    layoutId: 'B',
    english: 'STOP PLEASE',
    row2: '有落',
    row3: '唔該',
    colors: { english: 'blue', row2: 'red', row3: 'blue' },
  },
  {
    id: 'off-work',
    icon: '⏰',
    label: '準時收工',
    layoutId: 'B',
    english: 'OFF ON TIME',
    row2: '準時',
    row3: '收工',
    colors: { english: 'blue', row2: 'blue', row3: 'red' },
  },
  {
    id: 'mk-kt',
    icon: '📍',
    label: '旺角 / 觀塘',
    layoutId: 'B',
    english: 'MK TO KT',
    row2: '旺角',
    row3: '觀塘',
    colors: { english: 'blue', row2: 'blue', row3: 'red' },
  },
  {
    id: 'no-work',
    icon: '😵',
    label: '唔想返工',
    layoutId: 'B',
    english: 'NO WORK',
    row2: '唔想',
    row3: '返工',
    colors: { english: 'blue', row2: 'red', row3: 'blue' },
  },
  {
    id: 'thank-boss',
    icon: '🙏',
    label: '多謝老闆',
    layoutId: 'B',
    english: 'THANK BOSS',
    row2: '多謝',
    row3: '老闆',
    colors: { english: 'blue', row2: 'blue', row3: 'red' },
  },
  {
    id: 'hk-add-oil',
    icon: '🔥',
    label: '香港加油',
    layoutId: 'B',
    english: 'HONG KONG',
    row2: '香港',
    row3: '加油',
    colors: { english: 'blue', row2: 'blue', row3: 'red' },
  },
  {
    id: 'love-wife',
    icon: '❤️',
    label: '我最愛 靚老婆',
    layoutId: 'B',
    english: 'LOVE WIFE',
    row2: '我最愛',
    row3: '靚老婆',
    colors: { english: 'blue', row2: 'blue', row3: 'red' },
  },
  {
    id: 'none-of-my-business',
    icon: '🙅',
    label: '呢單嘢 唔係我跟開',
    layoutId: 'B',
    english: 'NONE OF MY BUSINESS',
    row2: '呢單嘢',
    row3: '唔係我跟開',
    colors: { english: 'blue', row2: 'blue', row3: 'red' },
  },
  {
    id: 'i-am-angry',
    icon: '💢',
    label: '喺呢個毛文 我要爆喇',
    layoutId: 'B',
    english: 'I AM ANGRY!',
    row2: '喺呢個毛文',
    row3: '我要爆喇',
    colors: { english: 'blue', row2: 'blue', row3: 'red' },
  },
  {
    id: 'salary-please',
    icon: '💸',
    label: '有汗出 無糧出',
    layoutId: 'B',
    english: 'SALARY PLEASE!',
    row2: '有汗出',
    row3: '無糧出',
    colors: { english: 'blue', row2: 'blue', row3: 'red' },
  },
  {
    id: 'performer',
    icon: '🎭',
    label: '人生如戲 全靠演技',
    layoutId: 'B',
    english: 'I AM THE PERFORMER',
    row2: '人生如戲',
    row3: '全靠演技',
    colors: { english: 'blue', row2: 'blue', row3: 'red' },
  },
  {
    id: 'cat-officer',
    icon: '🐱',
    label: '專業 剷屎官',
    layoutId: 'A',
    english: 'CAT TOILET OFFICER',
    left: '專',
    middle: '剷屎官',
    right: '業',
    colors: { english: 'blue', left: 'red', middle: 'blue', right: 'red' },
  },
];

const dom = {
  fontStatus: document.getElementById('font-status'),
  plateStage: document.getElementById('plate-stage'),
  previewContainer: document.getElementById('preview-container'),
  btnDownloadSvg: document.getElementById('btn-download-svg'),
  btnDownloadPng: document.getElementById('btn-download-png'),
  btnCopyPng: document.getElementById('btn-copy-png'),
  copyBtnLabel: document.getElementById('copy-btn-label'),
  downloadHint: document.getElementById('download-hint'),
  presetsGrid: document.getElementById('presets-grid'),
  themeBtns: document.querySelectorAll('.theme-btn'),
  previewModeBtns: document.querySelectorAll('.seg-btn[data-preview-mode]'),
  layoutCards: document.querySelectorAll('.layout-card'),
  ruleEnglish: document.getElementById('rule-english'),
  fieldsLayoutA: document.getElementById('fields-layout-A'),
  fieldsLayoutB: document.getElementById('fields-layout-B'),
  inputStroke: document.getElementById('input-stroke'),
  btnResetStroke: document.getElementById('btn-reset-stroke'),
  btnStrokeDec: document.getElementById('btn-stroke-dec'),
  btnStrokeInc: document.getElementById('btn-stroke-inc'),
  inputEnSpacing: document.getElementById('input-en-spacing'),
  btnResetEnSpacing: document.getElementById('btn-reset-en-spacing'),
  btnEnSpacingDec: document.getElementById('btn-en-spacing-dec'),
  btnEnSpacingInc: document.getElementById('btn-en-spacing-inc'),
  inputs: {
    english: document.getElementById('input-english'),
    left: document.getElementById('input-left'),
    middle: document.getElementById('input-middle'),
    right: document.getElementById('input-right'),
    row2: document.getElementById('input-row2'),
    row3: document.getElementById('input-row3'),
  },
  counts: {
    english: document.getElementById('count-english'),
    left: document.getElementById('count-left'),
    middle: document.getElementById('count-middle'),
    right: document.getElementById('count-right'),
    row2: document.getElementById('count-row2'),
    row3: document.getElementById('count-row3'),
  },
  errors: {
    english: document.getElementById('error-english'),
    left: document.getElementById('error-left'),
    middle: document.getElementById('error-middle'),
    right: document.getElementById('error-right'),
    row2: document.getElementById('error-row2'),
    row3: document.getElementById('error-row3'),
  },
};

const appState = {
  layoutId: CONFIG.defaultLayout,
  theme: 'midnight',
  previewMode: '2d',
  activePresetId: 'love-wife',
  fonts: null,
  isLoadingFonts: false,
  currentSvg: '',
  isValid: false,
  strokeScale: CONFIG.stroke.defaultScale,
  englishSpacingScale: CONFIG.englishSpacing.defaultScale,
  copyResetTimer: null,
  sharedEnglish: {
    text: CONFIG.layouts[CONFIG.defaultLayout].sample.english,
    color: CONFIG.layouts[CONFIG.defaultLayout].sample.colors.english,
  },
  byLayout: {
    A: {
      left: CONFIG.layouts.A.sample.left,
      middle: CONFIG.layouts.A.sample.middle,
      right: CONFIG.layouts.A.sample.right,
      colors: { ...CONFIG.layouts.A.sample.colors },
    },
    B: {
      row2: CONFIG.layouts.B.sample.row2,
      row3: CONFIG.layouts.B.sample.row3,
      colors: { ...CONFIG.layouts.B.sample.colors },
    },
  },
};

/**
 * 設定字型載入狀態膠囊樣式、文字與可選的重新載入按鈕。
 */
function setStatusBanner(type, message, options = {}) {
  dom.fontStatus.className = `pill-badge pill-status status-${type}`;
  dom.fontStatus.replaceChildren();

  const dot = document.createElement('span');
  dot.className = 'status-dot';
  dot.setAttribute('aria-hidden', 'true');
  dom.fontStatus.appendChild(dot);

  const textSpan = document.createElement('span');
  textSpan.className = 'status-text';
  textSpan.textContent = message;
  dom.fontStatus.appendChild(textSpan);

  if (options.showRetry) {
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'btn-retry';
    retryBtn.textContent = '重試';
    retryBtn.addEventListener('click', () => {
      loadFonts();
    });
    dom.fontStatus.appendChild(retryBtn);
  }
}

/**
 * 格式化字型載入進度訊息。
 */
function formatProgressMessage({ stage, label, loaded, total }) {
  if (stage === 'parsing') {
    return `載入字型中（正在解析${label}）…`;
  }
  if (total > 0) {
    const pct = Math.min(100, Math.round((loaded / total) * 100));
    return `載入字型中（${label} ${pct}%）…`;
  }
  return `載入字型中（${label}）…`;
}

/**
 * 切換「深宵紅Van」與「專線綠Van」主題。
 */
function setTheme(themeName) {
  appState.theme = themeName === 'green' ? 'green' : 'midnight';
  document.documentElement.setAttribute('data-theme', appState.theme);
  dom.themeBtns.forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.dataset.themeValue === appState.theme ? 'true' : 'false');
  });
}

/**
 * 切換預覽舞台模式（2D 向量／霓虹實景預覽）。
 */
function setPreviewMode(mode) {
  appState.previewMode = mode === 'mockup' ? 'mockup' : '2d';
  if (dom.plateStage) {
    dom.plateStage.classList.toggle('mode-2d', appState.previewMode === '2d');
    dom.plateStage.classList.toggle('mode-mockup', appState.previewMode === 'mockup');
  }
  dom.previewModeBtns.forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.dataset.previewMode === appState.previewMode ? 'true' : 'false');
  });
}

/**
 * 依目前版式規則規範化英文輸入。
 */
function sanitizeEnglishForLayout(value, layoutId = appState.layoutId) {
  const engCfg = CONFIG.layouts[layoutId].english;
  const pattern = engCfg.allowSpace ? /[^A-Z0-9 !]/g : /[^A-Z0-9!]/g;
  return String(value || '')
    .toUpperCase()
    .replace(pattern, '')
    .slice(0, engCfg.maxLength);
}

/**
 * 移除空白字元並依 Unicode 字元長度裁切中文輸入（避免截斷擴展字元）。
 */
function sanitizeChinese(value, maxLength) {
  const compact = String(value || '').replace(/\s+/g, '');
  return Array.from(compact).slice(0, maxLength).join('');
}

/**
 * 更新單一欄位紅／藍顏色按鈕的選中狀態（aria-pressed）。
 */
function writeSelectedColor(fieldName, colorValue) {
  if (fieldName === 'english') {
    appState.sharedEnglish.color = colorValue;
  } else {
    appState.byLayout[appState.layoutId].colors[fieldName] = colorValue;
  }
  document
    .querySelectorAll(`.color-btn[data-field="${fieldName}"]`)
    .forEach((btn) => {
      const isSelected = btn.dataset.color === colorValue;
      btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    });
}

/**
 * 更新各輸入欄即時字數顯示（例如 3 / 6）。
 */
function updateCharCount(fieldName, value, maxLength) {
  const el = dom.counts[fieldName];
  if (!el) return;
  const len = Array.from(String(value || '')).length;
  el.textContent = `${len} / ${maxLength}`;
  el.classList.toggle('is-full', len >= maxLength);
}

/**
 * 更新所有目前版式輸入欄的字數計數器。
 */
function refreshAllCharCounts() {
  const layoutId = appState.layoutId;
  const layoutCfg = CONFIG.layouts[layoutId];
  updateCharCount('english', dom.inputs.english.value, layoutCfg.english.maxLength);

  if (layoutId === 'A') {
    updateCharCount('left', dom.inputs.left.value, layoutCfg.chinese.left.maxLength);
    updateCharCount('middle', dom.inputs.middle.value, layoutCfg.chinese.middle.maxLength);
    updateCharCount('right', dom.inputs.right.value, layoutCfg.chinese.right.maxLength);
  } else if (layoutId === 'B') {
    updateCharCount('row2', dom.inputs.row2.value, layoutCfg.chinese.maxLength);
    updateCharCount('row3', dom.inputs.row3.value, layoutCfg.chinese.maxLength);
  }
}

/**
 * 共用滑桿數值正規化、進度條同步與重設按鈕文字更新。
 */
function updateScaleSliderDisplay(scaleValue, sliderCfg, inputEl, resetBtnEl, zeroLabel) {
  const min = sliderCfg.minScale;
  const max = sliderCfg.maxScale;
  const raw = Number.isFinite(scaleValue) ? scaleValue : sliderCfg.defaultScale;
  const num = Math.round(Math.min(max, Math.max(min, raw)) * 10) / 10;

  if (inputEl) {
    inputEl.value = String(num);
    const pct = ((num - min) / (max - min)) * 100;
    inputEl.style.setProperty('--slider-progress', `${pct.toFixed(1)}%`);
  }
  if (resetBtnEl) {
    if (num === 0 && zeroLabel) {
      resetBtnEl.textContent = zeroLabel;
    } else if (Math.abs(num - sliderCfg.defaultScale) < 0.05) {
      resetBtnEl.textContent = `預設 (${sliderCfg.defaultScale.toFixed(1)}×)`;
    } else {
      resetBtnEl.textContent = `${num.toFixed(1)}× · 重設`;
    }
  }
  return num;
}

/**
 * 更新描邊粗度滑桿進度條、微調數值與顯示標籤。
 */
function updateStrokeDisplay(scaleValue) {
  appState.strokeScale = updateScaleSliderDisplay(
    scaleValue,
    CONFIG.stroke,
    dom.inputStroke,
    dom.btnResetStroke,
    '無描邊 (0.0×)'
  );
}

/**
 * 更新英文字距闊度滑桿進度條、微調數值與顯示標籤。
 */
function updateEnSpacingDisplay(scaleValue) {
  appState.englishSpacingScale = updateScaleSliderDisplay(
    scaleValue,
    CONFIG.englishSpacing,
    dom.inputEnSpacing,
    dom.btnResetEnSpacing,
    '最緊密 (0.0×)'
  );
}

/**
 * 將目前畫面輸入內容存回對應版式狀態（供切換版式時保留內容）。
 */
function persistCurrentInputs() {
  const id = appState.layoutId;
  appState.sharedEnglish.text = sanitizeEnglishForLayout(dom.inputs.english.value, id);

  if (id === 'A') {
    const cfgA = CONFIG.layouts.A.chinese;
    appState.byLayout.A.left = sanitizeChinese(dom.inputs.left.value, cfgA.left.maxLength);
    appState.byLayout.A.middle = sanitizeChinese(dom.inputs.middle.value, cfgA.middle.maxLength);
    appState.byLayout.A.right = sanitizeChinese(dom.inputs.right.value, cfgA.right.maxLength);
  } else if (id === 'B') {
    const cfgB = CONFIG.layouts.B.chinese;
    appState.byLayout.B.row2 = sanitizeChinese(dom.inputs.row2.value, cfgB.maxLength);
    appState.byLayout.B.row3 = sanitizeChinese(dom.inputs.row3.value, cfgB.maxLength);
  }
}

/**
 * 切換版式顯示的輸入欄、英文規則與表單數值（保留共用英文與顏色）。
 */
function syncLayoutUi(layoutId) {
  const layoutCfg = CONFIG.layouts[layoutId];
  appState.layoutId = layoutId;

  dom.layoutCards.forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.dataset.layout === layoutId ? 'true' : 'false');
  });

  dom.fieldsLayoutA.hidden = layoutId !== 'A';
  dom.fieldsLayoutB.hidden = layoutId !== 'B';

  // 更新共用英文欄規則與長度上限
  dom.inputs.english.maxLength = layoutCfg.english.maxLength;
  dom.inputs.english.placeholder = layoutCfg.english.allowSpace
    ? '例如：LOVE WIFE（最多 12 字）'
    : '例如：BLMCSS（最多 8 字）';
  if (dom.ruleEnglish) {
    dom.ruleEnglish.textContent = layoutCfg.english.allowSpace
      ? `（最多 ${layoutCfg.english.maxLength} 字 · 含空格）`
      : `（最多 ${layoutCfg.english.maxLength} 字 · A–Z / 0–9）`;
  }

  // 保留共用英文文字與顏色
  const sanitizedEn = sanitizeEnglishForLayout(appState.sharedEnglish.text, layoutId);
  appState.sharedEnglish.text = sanitizedEn;
  dom.inputs.english.value = sanitizedEn;
  writeSelectedColor('english', appState.sharedEnglish.color);

  // 恢復該版式的中文字與顏色
  const saved = appState.byLayout[layoutId];
  if (layoutId === 'A') {
    dom.inputs.left.value = saved.left;
    dom.inputs.middle.value = saved.middle;
    dom.inputs.right.value = saved.right;
    writeSelectedColor('left', saved.colors.left);
    writeSelectedColor('middle', saved.colors.middle);
    writeSelectedColor('right', saved.colors.right);
  } else if (layoutId === 'B') {
    dom.inputs.row2.value = saved.row2;
    dom.inputs.row3.value = saved.row3;
    writeSelectedColor('row2', saved.colors.row2);
    writeSelectedColor('row3', saved.colors.row3);
  }

  refreshAllCharCounts();
}

/**
 * 更新港式金句靈感庫的選中狀態。
 */
function syncPresetHighlight(presetId) {
  appState.activePresetId = presetId;
  if (!dom.presetsGrid) return;
  dom.presetsGrid.querySelectorAll('.preset-pill').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.presetId === presetId);
  });
}

/**
 * 套用指定的港式金句範本（自動切換版式、填入文字與配色並即時預覽）。
 */
function applyPreset(preset) {
  if (!preset || !CONFIG.layouts[preset.layoutId]) return;

  appState.sharedEnglish.text = preset.english;
  appState.sharedEnglish.color = preset.colors.english;

  if (preset.layoutId === 'A') {
    appState.byLayout.A = {
      left: preset.left,
      middle: preset.middle,
      right: preset.right,
      colors: { ...preset.colors },
    };
  } else if (preset.layoutId === 'B') {
    appState.byLayout.B = {
      row2: preset.row2,
      row3: preset.row3,
      colors: { ...preset.colors },
    };
  }

  syncLayoutUi(preset.layoutId);
  syncPresetHighlight(preset.id);
  updatePreview();
}

/**
 * 渲染港式金句靈感庫膠囊按鈕。
 */
function renderPresetsGrid() {
  if (!dom.presetsGrid) return;
  dom.presetsGrid.replaceChildren();

  for (const preset of HK_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-pill';
    btn.dataset.presetId = preset.id;
    if (preset.id === appState.activePresetId) {
      btn.classList.add('is-active');
    }

    const icon = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = preset.icon;

    const label = document.createElement('span');
    label.textContent = preset.label;

    btn.append(icon, label);
    btn.addEventListener('click', () => applyPreset(preset));
    dom.presetsGrid.appendChild(btn);
  }
}

/**
 * 取得目前版式的牌面狀態供驗證與繪製使用。
 */
function getSignState() {
  const id = appState.layoutId;
  const english = sanitizeEnglishForLayout(dom.inputs.english.value, id);

  if (id === 'B') {
    const maxLen = CONFIG.layouts.B.chinese.maxLength;
    return {
      english,
      row2: sanitizeChinese(dom.inputs.row2.value, maxLen),
      row3: sanitizeChinese(dom.inputs.row3.value, maxLen),
      colors: {
        english: appState.sharedEnglish.color,
        row2: appState.byLayout.B.colors.row2,
        row3: appState.byLayout.B.colors.row3,
      },
      strokeScale: appState.strokeScale,
      englishSpacingScale: appState.englishSpacingScale,
    };
  }

  const cfgA = CONFIG.layouts.A.chinese;
  return {
    english,
    left: sanitizeChinese(dom.inputs.left.value, cfgA.left.maxLength),
    middle: sanitizeChinese(dom.inputs.middle.value, cfgA.middle.maxLength),
    right: sanitizeChinese(dom.inputs.right.value, cfgA.right.maxLength),
    colors: {
      english: appState.sharedEnglish.color,
      left: appState.byLayout.A.colors.left,
      middle: appState.byLayout.A.colors.middle,
      right: appState.byLayout.A.colors.right,
    },
    strokeScale: appState.strokeScale,
    englishSpacingScale: appState.englishSpacingScale,
  };
}

/**
 * 設定下載／複製按鈕啟用狀態。
 */
function setExportButtonsEnabled(enabled) {
  dom.btnDownloadSvg.disabled = !enabled;
  dom.btnDownloadPng.disabled = !enabled;
  if (dom.btnCopyPng) {
    dom.btnCopyPng.disabled = !enabled;
  }
}

/**
 * 更新缺字提示、即時預覽 SVG 與匯出按鈕可用狀態。
 */
function updatePreview() {
  const id = appState.layoutId;
  const signState = getSignState();
  persistCurrentInputs();
  refreshAllCharCounts();

  // 字型尚未載入完成前先顯示邊框，避免整頁空白
  if (!appState.fonts) {
    appState.isValid = false;
    appState.currentSvg = renderPlateFrameSvg(CONFIG);
    dom.previewContainer.innerHTML = appState.currentSvg;
    setExportButtonsEnabled(false);
    return;
  }

  const validation = validateSignInput(id, signState, appState.fonts, CONFIG);
  const activeFields = id === 'B' ? ['english', 'row2', 'row3'] : ['english', 'left', 'middle', 'right'];

  for (const field of ['english', 'left', 'middle', 'right', 'row2', 'row3']) {
    const errorEl = dom.errors[field];
    if (!errorEl) continue;
    const groupEl = errorEl.closest('.field-group');
    const missing = activeFields.includes(field) ? validation.fields[field] || [] : [];

    if (missing.length > 0) {
      errorEl.textContent = formatMissingMessage(missing);
      errorEl.hidden = false;
      if (groupEl) groupEl.classList.add('has-error');
    } else {
      errorEl.textContent = '';
      errorEl.hidden = true;
      if (groupEl) groupEl.classList.remove('has-error');
    }
  }

  // 缺字位置會直接留空，並停用下載直到所有字元有效
  appState.currentSvg = renderSignSvg(id, signState, appState.fonts, CONFIG);
  dom.previewContainer.innerHTML = appState.currentSvg;

  appState.isValid = validation.valid;
  setExportButtonsEnabled(validation.valid);

  if (!validation.valid) {
    dom.downloadHint.textContent = '尚有文字不在字庫內，請修正後方可匯出或複製檔案。';
    dom.downloadHint.hidden = false;
  } else {
    dom.downloadHint.textContent = '';
    dom.downloadHint.hidden = true;
  }
}

/**
 * 為文字欄位綁定事件，並正確處理中文輸入法組字（IME composition）。
 */
function bindTextInput(inputEl, transformFn) {
  if (!inputEl) return;
  let isComposing = false;

  inputEl.addEventListener('compositionstart', () => {
    isComposing = true;
  });

  inputEl.addEventListener('compositionend', () => {
    isComposing = false;
    const nextValue = transformFn(inputEl.value);
    if (inputEl.value !== nextValue) {
      inputEl.value = nextValue;
    }
    syncPresetHighlight(null);
    updatePreview();
  });

  inputEl.addEventListener('input', () => {
    if (isComposing) {
      return;
    }
    const nextValue = transformFn(inputEl.value);
    if (inputEl.value !== nextValue) {
      inputEl.value = nextValue;
    }
    syncPresetHighlight(null);
    updatePreview();
  });
}

/**
 * 綁定全部介面互動事件。
 */
function bindEvents() {
  dom.themeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      setTheme(btn.dataset.themeValue);
    });
  });

  dom.previewModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      setPreviewMode(btn.dataset.previewMode);
    });
  });

  dom.layoutCards.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextLayout = btn.dataset.layout;
      if (!nextLayout || nextLayout === appState.layoutId || !CONFIG.layouts[nextLayout]) {
        return;
      }
      persistCurrentInputs();
      syncLayoutUi(nextLayout);
      syncPresetHighlight(null);
      updatePreview();
    });
  });

  bindTextInput(dom.inputs.english, (val) => sanitizeEnglishForLayout(val, appState.layoutId));
  bindTextInput(dom.inputs.left, (val) =>
    sanitizeChinese(val, CONFIG.layouts.A.chinese.left.maxLength)
  );
  bindTextInput(dom.inputs.middle, (val) =>
    sanitizeChinese(val, CONFIG.layouts.A.chinese.middle.maxLength)
  );
  bindTextInput(dom.inputs.right, (val) =>
    sanitizeChinese(val, CONFIG.layouts.A.chinese.right.maxLength)
  );
  bindTextInput(dom.inputs.row2, (val) =>
    sanitizeChinese(val, CONFIG.layouts.B.chinese.maxLength)
  );
  bindTextInput(dom.inputs.row3, (val) =>
    sanitizeChinese(val, CONFIG.layouts.B.chinese.maxLength)
  );

  document.querySelectorAll('.color-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const { field, color } = btn.dataset;
      if (!field || !color) return;
      writeSelectedColor(field, color);
      syncPresetHighlight(null);
      updatePreview();
    });
  });

  const bindScaleSlider = (sliderCfg, inputEl, decBtnEl, incBtnEl, resetBtnEl, getVal, updateFn) => {
    if (inputEl) {
      inputEl.min = String(sliderCfg.minScale);
      inputEl.max = String(sliderCfg.maxScale);
      inputEl.step = String(sliderCfg.step);
      inputEl.addEventListener('input', () => {
        updateFn(parseFloat(inputEl.value));
        updatePreview();
      });
    }
    if (decBtnEl) {
      decBtnEl.addEventListener('click', () => {
        updateFn(getVal() - sliderCfg.step);
        updatePreview();
      });
    }
    if (incBtnEl) {
      incBtnEl.addEventListener('click', () => {
        updateFn(getVal() + sliderCfg.step);
        updatePreview();
      });
    }
    if (resetBtnEl) {
      resetBtnEl.addEventListener('click', () => {
        updateFn(sliderCfg.defaultScale);
        updatePreview();
      });
    }
  };

  bindScaleSlider(
    CONFIG.stroke,
    dom.inputStroke,
    dom.btnStrokeDec,
    dom.btnStrokeInc,
    dom.btnResetStroke,
    () => appState.strokeScale,
    updateStrokeDisplay
  );

  bindScaleSlider(
    CONFIG.englishSpacing,
    dom.inputEnSpacing,
    dom.btnEnSpacingDec,
    dom.btnEnSpacingInc,
    dom.btnResetEnSpacing,
    () => appState.englishSpacingScale,
    updateEnSpacingDisplay
  );

  dom.btnDownloadSvg.addEventListener('click', () => {
    if (!appState.isValid || !appState.currentSvg) return;
    const textOnlySvg = renderSignSvg(
      appState.layoutId,
      getSignState(),
      appState.fonts,
      CONFIG,
      { includeFrame: false }
    );
    downloadSvg(textOnlySvg, CONFIG.export.svgFilename);
  });

  dom.btnDownloadPng.addEventListener('click', async () => {
    if (!appState.isValid || !appState.currentSvg) return;
    dom.btnDownloadPng.disabled = true;
    try {
      await downloadPng(
        appState.currentSvg,
        CONFIG.export.pngWidth,
        CONFIG.export.pngHeight,
        CONFIG.export.pngFilename
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusBanner('error', `PNG 匯出失敗：${msg}`);
    } finally {
      dom.btnDownloadPng.disabled = !appState.isValid;
    }
  });

  if (dom.btnCopyPng) {
    dom.btnCopyPng.addEventListener('click', async () => {
      if (!appState.isValid || !appState.currentSvg) return;
      dom.btnCopyPng.disabled = true;
      try {
        await copyPngToClipboard(
          appState.currentSvg,
          CONFIG.export.pngWidth,
          CONFIG.export.pngHeight
        );
        if (dom.copyBtnLabel) {
          dom.copyBtnLabel.textContent = '已複製！';
        }
        dom.btnCopyPng.classList.add('is-copied');
        if (appState.copyResetTimer) {
          clearTimeout(appState.copyResetTimer);
        }
        appState.copyResetTimer = setTimeout(() => {
          if (dom.copyBtnLabel) {
            dom.copyBtnLabel.textContent = '複製圖片 (Quick Copy)';
          }
          dom.btnCopyPng.classList.remove('is-copied');
        }, 2000);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        dom.downloadHint.textContent = `複製失敗：${msg}`;
        dom.downloadHint.hidden = false;
      } finally {
        dom.btnCopyPng.disabled = !appState.isValid;
      }
    });
  }
}

/**
 * 非同步載入英文與中文字型，並即時更新狀態膠囊進度與錯誤重試按鈕。
 */
async function loadFonts() {
  if (appState.isLoadingFonts) return;
  appState.isLoadingFonts = true;
  setStatusBanner('loading', '載入字型中（LiberationSans / FreeHKKai）…');

  try {
    const loaded = await loadAllFonts(CONFIG, globalThis.opentype, {
      onProgress: (info) => {
        setStatusBanner('loading', formatProgressMessage(info));
      },
    });
    appState.fonts = loaded;
    setStatusBanner('ready', '字型載入完成 (LiberationSans / FreeHKKai)');
    updatePreview();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setStatusBanner('error', msg, { showRetry: true });
    appState.fonts = null;
    updatePreview();
  } finally {
    appState.isLoadingFonts = false;
  }
}

/**
 * 應用程式啟動進入點：先繪製外框與預設版式，再非同步載入字型。
 */
function init() {
  setTheme('midnight');
  setPreviewMode('2d');
  renderPresetsGrid();
  syncLayoutUi(CONFIG.defaultLayout);
  updateStrokeDisplay(CONFIG.stroke.defaultScale);
  updateEnSpacingDisplay(CONFIG.englishSpacing.defaultScale);
  updatePreview();
  bindEvents();
  loadFonts();
}

init();
