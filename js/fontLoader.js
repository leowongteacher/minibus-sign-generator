import { CONFIG } from './config.js';

const DEFAULT_TIMEOUT_MS = 10000;

/**
 * 以串流方式讀取 Fetch 回應並回報下載進度，同時在收到資料區塊時重設閒置逾時。
 *
 * @param {Response} response
 * @param {((info: { loaded: number, total: number }) => void) | undefined} onProgress
 * @param {() => void} resetTimeout
 * @returns {Promise<ArrayBuffer>}
 */
async function readResponseWithProgress(response, onProgress, resetTimeout) {
  const totalHeader = response.headers?.get('content-length');
  const total = totalHeader ? Number(totalHeader) : 0;

  if (!response.body || typeof response.body.getReader !== 'function') {
    const buffer = await response.arrayBuffer();
    if (typeof onProgress === 'function') {
      onProgress({ loaded: buffer.byteLength, total: total || buffer.byteLength });
    }
    return buffer;
  }

  const reader = response.body.getReader();
  const chunks = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    resetTimeout();
    chunks.push(value);
    loaded += value.byteLength;
    if (typeof onProgress === 'function') {
      onProgress({ loaded, total });
    }
  }

  const combined = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined.buffer;
}

/**
 * 依序嘗試從候選 URL 載入單一字型檔（使用 fetch + opentype.parse）。
 * 支援下載進度回報、閒置逾時中斷與 lowMemory 快速解析。
 *
 * @param {string|string[]} urls - 單一或多個字型路徑
 * @param {object} [opentypeLib] - opentype.js 全域物件
 * @param {{ timeoutMs?: number, onProgress?: (info: { stage: string, loaded: number, total: number }) => void }} [options]
 * @returns {Promise<{ font: object, url: string }>}
 */
export async function loadFontFromUrls(
  urls,
  opentypeLib = globalThis.opentype,
  options = {}
) {
  if (!opentypeLib || typeof opentypeLib.parse !== 'function') {
    throw new Error('找不到 opentype.js 解析器，請確認 lib/opentype.min.js 已正確載入。');
  }

  const timeoutMs =
    typeof options.timeoutMs === 'number' && options.timeoutMs > 0
      ? options.timeoutMs
      : CONFIG.fonts?.timeoutMs || DEFAULT_TIMEOUT_MS;
  const onProgress = options.onProgress;
  const candidates = Array.isArray(urls) ? urls : [urls];
  const errors = [];
  let hadTimeout = false;

  for (const url of candidates) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    let timerId = null;

    const resetTimeout = () => {
      if (timerId !== null) {
        clearTimeout(timerId);
      }
      if (controller) {
        timerId = setTimeout(() => controller.abort(), timeoutMs);
      }
    };

    try {
      resetTimeout();
      const response = await fetch(url, controller ? { signal: controller.signal } : undefined);
      if (!response.ok) {
        errors.push(`${url}（HTTP ${response.status}）`);
        continue;
      }

      const buffer = await readResponseWithProgress(
        response,
        (info) => {
          if (typeof onProgress === 'function') {
            onProgress({ stage: 'downloading', ...info });
          }
        },
        resetTimeout
      );

      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }

      if (typeof onProgress === 'function') {
        onProgress({ stage: 'parsing', loaded: buffer.byteLength, total: buffer.byteLength });
      }

      const font = opentypeLib.parse(buffer, { lowMemory: true });
      return { font, url };
    } catch (err) {
      if (err && err.name === 'AbortError') {
        hadTimeout = true;
        errors.push(`${url}（下載逾時，超過 ${Math.round(timeoutMs / 1000)} 秒未收到回應）`);
      } else {
        const reason = err instanceof Error ? err.message : String(err);
        errors.push(`${url}（${reason}）`);
      }
    } finally {
      if (timerId !== null) {
        clearTimeout(timerId);
      }
    }
  }

  const isFileProtocol =
    typeof window !== 'undefined' && window.location && window.location.protocol === 'file:';

  let hint;
  if (isFileProtocol) {
    hint = '偵測到您正以 file:// 直接開啟網頁，瀏覽器會阻擋字型 fetch；請改用本機伺服器（例如 python -m http.server 8000 --bind 127.0.0.1）開啟。';
  } else if (hadTimeout) {
    hint = '若您於 Windows 終端機執行本機伺服器，請檢查是否因點擊終端機視窗而觸發「快速編輯」暫停（按 Enter 或 Esc 即可恢復），並建議使用 python -m http.server 8000 --bind 127.0.0.1 及存取 http://127.0.0.1:8000。';
  } else {
    hint = '請確認字型檔案已放在 fonts/ 資料夾且透過本機伺服器存取（建議使用 python -m http.server 8000 --bind 127.0.0.1）。';
  }

  throw new Error(`字型載入失敗：${errors.join('；')}。${hint}`);
}

/**
 * 依序載入英文與中文字型（先載入較小的英文字型，再載入中文字型，避免單執行緒本機伺服器併發阻塞）。
 *
 * @param {object} [config] - 版面與字型設定物件
 * @param {object} [opentypeLib] - opentype.js 全域物件
 * @param {{ timeoutMs?: number, onProgress?: (info: { stage: string, label: string, loaded: number, total: number }) => void }} [options]
 * @returns {Promise<{ enFont: object, zhFont: object, loadedUrls: { en: string, zh: string } }>}
 */
export async function loadAllFonts(
  config = CONFIG,
  opentypeLib = globalThis.opentype,
  options = {}
) {
  const onProgress = options.onProgress;
  const emit = (label, info) => {
    if (typeof onProgress === 'function') {
      onProgress({ label, ...info });
    }
  };

  const baseTimeoutMs =
    typeof options.timeoutMs === 'number' && options.timeoutMs > 0
      ? options.timeoutMs
      : config.fonts?.timeoutMs || DEFAULT_TIMEOUT_MS;

  emit('英文字型', { stage: 'downloading', loaded: 0, total: 0 });
  const enResult = await loadFontFromUrls(config.fonts.en, opentypeLib, {
    timeoutMs: baseTimeoutMs,
    onProgress: (info) => emit('英文字型', info),
  });

  emit('中文字型', { stage: 'downloading', loaded: 0, total: 0 });
  const zhResult = await loadFontFromUrls(config.fonts.zh, opentypeLib, {
    timeoutMs: baseTimeoutMs,
    onProgress: (info) => emit('中文字型', info),
  });

  return {
    enFont: enResult.font,
    zhFont: zhResult.font,
    loadedUrls: {
      en: enResult.url,
      zh: zhResult.url,
    },
  };
}
