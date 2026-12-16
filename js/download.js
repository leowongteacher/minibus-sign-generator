/**
 * 觸發瀏覽器下載指定的 Blob 檔案並釋放暫時 URL。
 */
export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * 將 SVG 字串打包成 Blob 下載為 .svg 檔案。
 *
 * @param {string} svgString
 * @param {string} [filename]
 */
export function downloadSvg(svgString, filename = 'minibus-sign.svg') {
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  triggerBlobDownload(blob, filename);
}

/**
 * 透過離屏 Canvas 將 SVG 向量圖光柵化為指定像素解像度的 PNG Blob。
 *
 * @param {string} svgString
 * @param {number} [width=1160]
 * @param {number} [height=840]
 * @returns {Promise<Blob>}
 */
export function renderSvgToPngBlob(svgString, width = 1160, height = 840) {
  return new Promise((resolve, reject) => {
    // 僅替換開頭 <svg ...> 標籤上的 width 與 height，保留 viewBox="0 0 58 42"
    const scaledSvg = svgString.replace(/<svg\b([^>]*)>/, (fullMatch, attrs) => {
      const updatedAttrs = attrs
        .replace(/\bwidth="[^"]*"/, `width="${width}"`)
        .replace(/\bheight="[^"]*"/, `height="${height}"`);
      return `<svg${updatedAttrs}>`;
    });

    const svgBlob = new Blob([scaledSvg], { type: 'image/svg+xml;charset=utf-8' });
    const svgUrl = URL.createObjectURL(svgBlob);
    const img = new Image();

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('無法取得 Canvas 2D 繪圖環境');
        }

        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        URL.revokeObjectURL(svgUrl);

        canvas.toBlob((pngBlob) => {
          if (!pngBlob) {
            reject(new Error('PNG 轉換失敗'));
            return;
          }
          resolve(pngBlob);
        }, 'image/png');
      } catch (err) {
        URL.revokeObjectURL(svgUrl);
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(svgUrl);
      reject(new Error('無法將 SVG 載入為影像以產生 PNG'));
    };

    img.src = svgUrl;
  });
}

/**
 * 透過離屏 Canvas 將 SVG 向量圖輸出為指定像素解像度的 PNG 下載。
 *
 * @param {string} svgString
 * @param {number} [width=1160]
 * @param {number} [height=840]
 * @param {string} [filename='minibus-sign.png']
 * @returns {Promise<void>}
 */
export async function downloadPng(
  svgString,
  width = 1160,
  height = 840,
  filename = 'minibus-sign.png'
) {
  const pngBlob = await renderSvgToPngBlob(svgString, width, height);
  triggerBlobDownload(pngBlob, filename);
}

/**
 * 將目前 SVG 轉換為 PNG 並寫入系統剪貼簿（Quick Copy）。
 *
 * @param {string} svgString
 * @param {number} [width=1160]
 * @param {number} [height=840]
 * @returns {Promise<void>}
 */
export async function copyPngToClipboard(svgString, width = 1160, height = 840) {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== 'function' ||
    typeof ClipboardItem === 'undefined'
  ) {
    throw new Error('此瀏覽器或環境不支援剪貼簿圖片複製');
  }
  const pngBlob = await renderSvgToPngBlob(svgString, width, height);
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
}
