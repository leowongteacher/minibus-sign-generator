# 香港小巴牌 Generator（HK Minibus Sign Generator）

純前端（HTML + CSS + JavaScript，無需後端、不用框架）的「香港小巴牌 Generator」網頁，採用**深宵香港霓虹紅 Van（Hong Kong Midnight Neon）**與**專線綠 Van（Green Line）**雙主題暗黑玻璃擬態介面。輸入英文與繁體中文後可即時預覽 2D 向量與香港夜景實景效果，並匯出純 `<path>` 向量 SVG、高解像度 PNG 或一鍵複製到剪貼簿。

- **網站連結**：[https://github.com/leowongteacher/minibus-sign-generator](https://leowongteacher.github.io/minibus-sign-generator/)
- **作者**：[Leowongteacher](https://github.com/leowongteacher)

---

## 功能特色

- **實體比例規格**：58mm × 42mm 橫向小巴牌（`width="58mm" height="42mm" viewBox="0 0 58 42"`，座標單位為 mm），白色圓角底搭配 0.8mm 深藍黑色邊框。
- **預設載入版式 A（我愛呂中）**：一進入網站即呈現經典三欄「`BLMCSS / 我 呂中 愛`」，並支援視覺化卡片切換至版式 B（兩行橫排中文）：
  - **版式 A（經典三欄，預設）**：上方英文（最多 20 字，支援 `A–Z`、`0–9`、空格與 `!`）＋ 下方自由香港楷書左（1 字）、中（1–3 字自動上下排列）、右（1 字）。
  - **版式 B（三層橫排）**：第 1 層英文（最多 20 字，支援空格與 `!`，放不下時自動橫向壓縮至 `0.55`）＋ 第 2、3 層中文（各最多 6 字，兩行字高與行高完全一致，字數 `> 3` 自動等比例縮小並均勻置中）。
- **兩步驟原地製作流程**：頂部導覽列提供「**① 設計小巴牌** → **② 3D 鎖匙扣輸出**」原地切換，亦可在匯出區點擊「**下一步：進入 3D 鎖匙扣建模**」或預覽分頁「**🧊 3D 鎖匙扣**」無縫進入 3D 模式。
- **首屏跑馬燈「港式金句靈感庫」**：置頂單行無縫跑馬燈收錄 13 組港式範本（「我愛呂中」「我最愛 靚老婆」「有落唔該」「呢單嘢 唔係我跟開」「專業 剷屎官」「人生如戲 全靠演技」等），附「**🎲 隨機**」抽籤與暫停／繼續控制，步驟 1 與步驟 2 皆可即時套用。
- **純向量 `<path>` 輸出與複製**：
  - 透過本地 `lib/opentype.min.js` 的 `font.getPath()` 將所有文字轉為純 SVG `<path>`（完全不含 `<text>` 標籤）。
  - 支援下載 `minibus-sign.svg`、`minibus-sign.png`（`1160 × 840 px`，約 20 倍解像度）及「複製圖片 (Quick Copy)」至系統剪貼簿。
- **3D 鎖匙扣 STL / 多色 3MF 輸出**：
  - 全程於瀏覽器純前端以 2.5D 幾何直接拉伸生成水密（Manifold）網格，並使用本地 Three.js 即時互動預覽（白底／藍字／紅字 3 色）。
  - 支援鎖匙扣孔（左上外凸吊耳／左上內孔／無孔）、尺寸倍率（`0.75x`–`4.0x`，孔徑維持 `3.0–8.0 mm`）、底板厚度（`2 mm`／`3 mm`）、立體浮雕（字凸 `1.0 mm`）或平面鑲嵌（正面朝下印）款式。
  - 支援匯出 Creality Print / OrcaSlicer 相容多色 `.3mf`、依顏色分檔之分色 STL（ZIP）與單一合併 `.stl`。
- **油漆描邊粗細微調**：預設 `1.5×`（範圍 `0.0×`–`3.0×`，附 `−` / `+` 微調與一鍵重設）。
- **即時逐字缺字檢測**：以 `font.charToGlyph(ch).index === 0` 逐字檢查；缺字時於該欄下方顯示紅字「此字不在字庫內：X」，該字位留空並停用匯出按鈕直到修正。

---

## 專案檔案架構

```text
minibus-sign-generator/
├─ index.html                       # 主頁面
├─ css/
│  ├─ style.css                     # 深宵紅Van／專線綠Van 雙主題與響應式樣式
│  └─ keychain3d.css                # 3D 鎖匙扣互動預覽與匯出區塊樣式
├─ js/
│  ├─ config.js                     # 共用牌面、描邊、字型與版式 A／B 參數
│  ├─ fontLoader.js                 # fetch + opentype.parse 載入字型（10 秒逾時與進度回報）
│  ├─ glyphCheck.js                 # 逐字缺字檢查（charToGlyph().index === 0）
│  ├─ renderSvg.js                  # 依版式註冊表繪製純 <path> SVG 與匯出分色 2D 多邊形
│  ├─ meshBuilder.js                # 純前端 2.5D 水密三角形網格建構（立體浮雕／平面鑲嵌）
│  ├─ exporters3d.js                # Binary STL、分色 STL（ZIP）與多色 3MF 打包匯出器
│  ├─ keychain3d.js                 # Three.js 互動 3D 預覽與鎖匙扣輸出面板控制器
│  ├─ download.js                   # SVG Blob 下載、Canvas PNG 匯出與剪貼簿複製
│  └─ main.js                       # 主題／預覽模式／版式切換、金句範本與事件綁定
├─ lib/
│  ├─ opentype.min.js               # 本地 opentype.js 函式庫（MIT License）
│  ├─ clipper.js                    # 本地 ClipperLib 2D 多邊形布林運算庫（BSL-1.0）
│  ├─ earcut.js                     # 本地 Mapbox Earcut 2D 三角化庫（ISC License）
│  ├─ jszip.min.js                  # 本地 JSZip 壓縮打包庫（MIT / GPLv3）
│  ├─ three.module.min.js           # 本地 Three.js 3D 渲染庫（MIT License）
│  └─ OrbitControls.js              # 本地 Three.js 軌道相機控制器（MIT License）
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

## 3D 鎖匙扣製作與 Creality Print 匯入步驟

點擊頂部步驟條「**2 3D 鎖匙扣輸出**」或匯出區「**下一步：進入 3D 鎖匙扣建模（STL / 多色 3MF）→**」，即可原地切換至 3D 模型預覽與匯出模式（白底、藍字、紅字 3 色）：

### 方式 A：Creality CFS 多色機（最推薦使用 `.3mf`）
1. 在頁面選擇鎖匙扣孔（建議「左上外凸吊耳」，不會遮到英文字）、倍率（`0.75x`–`4.0x`）、款式與厚度。
2. 點擊「**下載 3MF（多色・Creality Print 適用）**」——`.3mf` 已將底板與文字綁定為單一父組件，文字 Z 高度會自動鎖定、**不會跌落熱床**。
3. 在 Creality Print 選擇 **檔案 → 匯入 → 匯入模型（Ctrl+I）**（或選擇「僅匯入幾何」，避免覆蓋您原本的印表機設定）。
4. 若顏色未自動對應，於左側「物件」面板展開 `minibus-sign`，分別對各部件按鍵盤數字鍵 `1`（白底板）、`2`（藍字）、`3`（紅字）對應 CFS 料槽即可。
5. **平面鑲嵌款提示**：若選擇「平面鑲嵌（正面朝下印）」，匯出檔案**已自動翻轉為正面朝下貼齊 `Z = 0`**，匯入 Creality Print 後**無需手動翻面**，直接貼緊紋理 PEI 熱床列印即得平滑正面且大幅減少換料廢料。

### 方式 B：分色 STL（ZIP）匯入
- **Creality Print 5 / 6（立體浮雕款）**：Creality Print 會將獨立拖入的 STL 強制貼地（`Z = 0`），請依以下方式組裝：
  1. 先將 `_base.stl` 拖入畫布。
  2. 在左側「物件」清單對底板右鍵 →「**新增零件（Add Part）→ 載入**」，分別加入 `_blue.stl` 與 `_red.stl`。
  3. 若已一次全部拖入，請全選所有物件 → 右鍵「**合併（Assemble）**」；再於左側展開群組點選文字子零件，將 Z 座標設為 **`2.5 mm`**（薄底 2 mm）或 **`3.5 mm`**（厚底 3 mm）（因零件原點為 Z 中心點，文字高 1 mm 中心位於 `2 + 0.5 = 2.5`）。
- **Creality Print（平面鑲嵌款）**：所有分色件皆已自動翻轉並貼齊 `Z = 0`，直接「合併（Assemble）」對齊 XY 後即可列印，完全不需調整 Z 高度。
- **OrcaSlicer / Bambu Studio**：全選所有 `.stl` 一次拖入，於彈出視窗點「**是（作為單一多零件物件載入）**」即可自動鎖定位置與分色。

### 方式 C：單色機分層換料（立體浮雕 STL）
1. 選擇「立體浮雕（預設）」並點擊「**下載單一 STL**」。
2. 切片預覽後，將右側層高滑桿拉到 **`Z = 底板厚度` 之後的第一層文字層**（例如薄底 `2 mm` 設於 `2.2 mm` 層），右鍵點擊「**新增暫停（Add Pause）**」或「更換耗材」，印到該層暫停時手動換上紅／藍料即可印出雙色立體效果。

> **小尺寸列印建議**：倍率 `< 0.75x` 時繁體中文筆畫較細，建議調高頁面中的「筆畫描邊粗細」，並在切片軟體啟用 **Arachne 牆壁產生器**或換用 `0.2 mm` 噴嘴。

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
| ClipperLib（`lib/clipper.js`） | [Boost Software License 1.0](https://www.boost.org/LICENSE_1_0.txt) | 2D 多邊形布林運算與描邊烘焙 |
| Mapbox Earcut（`lib/earcut.js`） | [ISC License](LICENSES/earcut.txt) | 2D 多邊形三角化 |
| JSZip（`lib/jszip.min.js`） | [MIT / GPLv3](LICENSES/jszip.txt) | 瀏覽器端 ZIP 與 3MF 打包 |
| Three.js & OrbitControls（`lib/three.module.min.js`, `lib/OrbitControls.js`） | [MIT License](LICENSES/three.txt) | 互動式 3D 鎖匙扣預覽 |
