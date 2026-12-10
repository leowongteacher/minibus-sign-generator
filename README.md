# 香港小巴牌 Generator（HK Minibus Sign Generator）

純前端（HTML + CSS + JavaScript，無需後端、不用框架）的「香港小巴牌 Generator」網頁，採用**深宵香港霓虹紅 Van（Hong Kong Midnight Neon）**與**專線綠 Van（Green Line）**雙主題暗黑玻璃擬態介面。輸入英文與繁體中文後可即時預覽 2D 向量與香港夜景實景效果，並匯出純 `<path>` 向量 SVG、高解像度 PNG 或一鍵複製到剪貼簿。

- **網站連結**：[https://github.com/leowongteacher/minibus-sign-generator](https://leowongteacher.github.io/minibus-sign-generator/)
- **作者**：[Leowongteacher](https://github.com/leowongteacher)

---

## 功能特色

- **實體比例規格**：58mm × 42mm 橫向小巴牌（`width="58mm" height="42mm" viewBox="0 0 58 42"`，座標單位為 mm），白色圓角底搭配 0.8mm 深藍黑色邊框。
- **雙版式視覺化切換**：附示意圖卡片切換，保留共用英文內容並即時顯示字數計數器：
  - **版式 A（經典三欄）**：上方英文（最多 20 字，支援 `A–Z`、`0–9`、空格與 `!`）＋ 下方自由香港楷書左（1 字）、中（1–3 字自動上下排列）、右（1 字）。
  - **版式 B（三層橫排）**：第 1 層英文（最多 20 字，支援空格與 `!`，放不下時自動橫向壓縮至 `0.55`）＋ 第 2、3 層中文（各最多 6 字，兩行字高與行高完全一致，字數 `> 3` 自動等比例縮小並均勻置中）。
- **雙預覽模式與雙霓虹主題**：
  - **2D 向量模式**：清晰白底黑框紅藍油漆字，方便檢查印刷與向量細節。
  - **霓虹實景預覽 (Live Mockup)**：搭配香港深宵街景底圖與透明發光亞加力水牌特效（僅影響預覽，不影響匯出成品）。
  - 支援右上角切換「**深宵紅Van (MIDNIGHT)**」與「**專線綠Van (GREEN LINE)**」主題。
- **13 組港式金句靈感庫 (HK Slang Presets)**：內建「我愛呂中」「我最愛 靚老婆」「有落唔該」「呢單嘢 唔係我跟開」「專業 剷屎官」「人生如戲 全靠演技」等 13 組港式範本，點擊即套用。
- **純向量 `<path>` 輸出與複製**：
  - 透過本地 `lib/opentype.min.js` 的 `font.getPath()` 將所有文字轉為純 SVG `<path>`（完全不含 `<text>` 標籤）。
  - 支援下載 `minibus-sign.svg`、`minibus-sign.png`（`1160 × 840 px`，約 20 倍解像度）及「複製圖片 (Quick Copy)」至系統剪貼簿。
- **油漆描邊粗細微調**：預設 `1.5×`（範圍 `0.0×`–`3.0×`，附 `−` / `+` 微調與一鍵重設）。
- **即時逐字缺字檢測**：以 `font.charToGlyph(ch).index === 0` 逐字檢查；缺字時於該欄下方顯示紅字「此字不在字庫內：X」，該字位留空並停用匯出按鈕直到修正。

---

## 專案檔案架構

```text
minibus-sign-generator/
├─ index.html                       # 主頁面
├─ css/
│  └─ style.css                     # 深宵紅Van／專線綠Van 雙主題與響應式樣式
├─ js/
│  ├─ config.js                     # 共用牌面、描邊、字型與版式 A／B 參數
│  ├─ fontLoader.js                 # fetch + opentype.parse 載入字型（10 秒逾時與進度回報）
│  ├─ glyphCheck.js                 # 逐字缺字檢查（charToGlyph().index === 0）
│  ├─ renderSvg.js                  # 依版式註冊表與 bounding box 繪製純 <path> SVG
│  ├─ download.js                   # SVG Blob 下載、Canvas PNG 匯出與剪貼簿複製
│  └─ main.js                       # 主題／預覽模式／版式切換、金句範本與事件綁定
├─ lib/
│  └─ opentype.min.js               # 本地 opentype.js 函式庫（MIT License，不用 CDN）
├─ fonts/
│  ├─ LiberationSans-Bold.ttf       # 上方英文字型（SIL OFL 1.1）
│  ├─ FreeHKKai-subset.ttf          # 子集化＋粵語補字楷書（約 5,086 字）
│  ├─ 1.build_chars.py              # 彙整字元清單腳本
│  ├─ 2.check.py                    # 字庫缺字檢測腳本
│  ├─ 3.build_font.py               # 合併補字與子集化建置腳本
│  └─ *.txt                         # 常用字、地名與粵語補字清單
├─ assets/
│  ├─ layout-A.jpeg                 # 版式 A 示意圖
│  ├─ layout-B.jpeg                 # 版式 B 示意圖
│  ├─ hk-night-street.jpg           # 霓虹實景預覽街景底圖
│  ├─ sample-A.svg                  # 版式 A 向量範本
│  └─ sample-B.svg                  # 版式 B 向量範本
├─ LICENSES/                        # 完整字型與第三方授權說明頁
├─ LICENSE                          # 本專案原始碼 MIT 授權
└─ README.md
```

---

## 本機執行方法

由於瀏覽器安全性限制（CORS），**不能直接雙擊 `index.html`（`file://` 協定）開啟**，否則 `fetch()` 讀取本地字型檔會被阻擋。請於專案根目錄（有 `index.html` 的那一層）啟動本機伺服器：

```bash
python -m http.server 8000 --bind 127.0.0.1
```

啟動後，於瀏覽器開啟：

```text
http://127.0.0.1:8000
```

> **Windows 提示**：加上 `--bind 127.0.0.1` 可避免 `localhost` IPv6 (`::1`) 連線延遲；於執行伺服器的 PowerShell / CMD 視窗內請勿反白選取文字，以免觸發「快速編輯」模式暫停伺服器輸出。亦可透過 GitHub Pages 直接部署為純靜態網站。

---

## 字型子集化與補字指令

為避免公開倉庫體積過大，原始完整字型（`Free-HK-Kai_4700-v1.02.ttf`、`TW-Kai-98_1.ttf`）已列入 `.gitignore`，專案僅隨附已處理好的 `fonts/FreeHKKai-subset.ttf`（約 5,086 字）。

若需自行增減支援字元，請先安裝 `fonttools`：

```bash
pip install fonttools
```

### 方式一：僅對單一字型子集化

```bash
pyftsubset <原字型> --text-file=chars.txt --layout-features=* --output-file=FreeHKKai-subset.ttf
```

### 方式二：以全字庫補字後再子集化

將下載的 `Free-HK-Kai_4700-v1.02.ttf` 與 `TW-Kai-98_1.ttf` 放入 `fonts/`，編輯 `fonts/chars.txt` 或 `fonts/patch_chars.txt` 後執行：

```bash
cd fonts
python 1.build_chars.py
python 3.build_font.py
```

---

## 如何修改 `js/config.js`

所有座標、字體大小、字距、描邊與配色參數均集中於 `js/config.js` 的 `CONFIG` 物件（單位為 `mm`）：

- **共用設定**：`CONFIG.plate`、`CONFIG.border`（`58 × 42 mm`、0.8mm 圓角邊框）、`CONFIG.fonts`（含 `timeoutMs: 10000`）、`CONFIG.stroke`（預設 `1.5×`、`0.0×`–`3.0×`）、`CONFIG.colors`、`CONFIG.export`（PNG `1160 × 840`）。
- **版式 A（`CONFIG.layouts.A`）**：調整 `english` 與 `chinese.left`、`chinese.middle.layouts[1|2|3]`、`chinese.right`。
- **版式 B（`CONFIG.layouts.B`）**：調整 `english`（`scaleX`、`minScaleX`、`maxLength`）與 `chinese`（`marginX`、`maxSize`、`row2Y`、`row3Y`、`rowHeight`、`minGap`、`maxLength`）。

---

## 如何新增版式

1. **在 `js/config.js` 新增一組設定**：於 `CONFIG.layouts` 下新增版式物件（例如 `C`）。
2. **在 `js/renderSvg.js` 註冊渲染函式**：實作 `renderLayoutC(...)` 並加入 `LAYOUT_RENDERERS`。
3. **在 `js/glyphCheck.js`、`index.html` 與 `js/main.js` 補上對應驗證與輸入區塊**。

---

## 版權與授權聲明（Copyright & Licenses）

本專案原始碼與第三方資源分開授權，詳見 [LICENSES/index.html](LICENSES/index.html)：

| 項目 | 授權條款 | 說明與出處 |
| --- | --- | --- |
| 本專案原始碼（HTML / CSS / JS / 腳本） | [MIT License](LICENSE) | Copyright (c) 2026 [Leowongteacher](https://github.com/leowongteacher) |
| 自由香港楷書（`fonts/FreeHKKai-subset.ttf` 主體） | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.zh-hant) | 來源：[自由香港字型計畫](https://freehkfonts.opensource.hk/download/)（已子集化並補字） |
| 全字庫正楷體（`TW-Kai` 粵語補字來源） | [政府資料開放授權條款－第 1 版](https://data.gov.tw/license) | 來源：[國家發展委員會中文標準交換碼全字庫（CNS11643）](https://www.cns11643.gov.tw/) |
| Liberation Sans Bold（`fonts/LiberationSans-Bold.ttf`） | [SIL OFL 1.1](https://openfontlicense.org/) | 來源：[Liberation Fonts](https://github.com/liberationfonts/liberation-fonts) · [LICENSES/AUTHORS](LICENSES/AUTHORS) |
| opentype.js（`lib/opentype.min.js`） | [MIT License](LICENSES/opentype.js) | Copyright (c) 2020 Frederik De Bleser |
