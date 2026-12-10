/**
 * 香港小巴牌 Simulator 設定檔（所有座標與尺寸單位均為 mm，對應 58mm × 42mm 實體小巴牌）。
 * 共用牌面、描邊、字型與各版式（A、B）設定皆集中於此；新增版式只需在 layouts 加一組設定與對應 render 函式。
 */
export const CONFIG = {
  // 共用牌面總尺寸與底色（mm）
  plate: {
    width: 58,
    height: 42,
    background: '#FFFFFF',
  },

  // 共用圓角深藍黑色外框（向內縮半個線寬，確保 0.8mm 邊框完整落在 58×42mm 畫布內）
  border: {
    x: 0.4,
    y: 0.4,
    width: 57.2,
    height: 41.2,
    rx: 2.8,
    ry: 2.8,
    stroke: '#141B2D',
    strokeWidth: 0.8,
  },

  // 標準小巴牌配色（僅提供紅／藍兩色）
  colors: {
    red: '#D71920',
    blue: '#1A3FBF',
  },

  // 字型路徑與 10 秒載入逾時設定
  fonts: {
    en: 'fonts/LiberationSans-Bold.ttf',
    zh: 'fonts/FreeHKKai-subset.ttf',
    timeoutMs: 10000,
  },

  // 油漆手寫描邊設定（預設 1.5×，滑桿以 1.5× 為中心範圍 0.0×–3.0×）
  stroke: {
    linejoin: 'round',
    linecap: 'round',
    defaultScale: 1.5,
    centerScale: 1.5,
    minScale: 0,
    maxScale: 3.0,
    step: 0.1,
  },

  // 英文字距闊度設定（預設 1.0×，範圍 0.0× 緊密至 2.0× 加闊）
  englishSpacing: {
    defaultScale: 1.0,
    minScale: 0,
    maxScale: 2.0,
    step: 0.1,
  },

  defaultLayout: 'B',

  // 各版式獨立排版與範本設定
  layouts: {
    // 版式 A：參考 assets/i-love-blmcss-vectorizer.svg（上英＋左中右三欄中文）
    A: {
      id: 'A',
      name: '版式 A（經典三欄：上英＋左中右）',
      shortDesc: '上英＋左中右三欄',
      diagramImage: 'assets/layout-A.jpeg',
      sampleImage: 'assets/sample-A.svg',
      sampleTitle: 'BLMCSS ／ 我 呂中 愛',
      sampleDesc: '參考原圖經典三欄：上方英文闊字距置中，下方左中右三欄自由香港楷書。',
      english: {
        marginX: 5.7,
        y: 3.2,
        height: 4.3,
        scaleX: 0.78,
        minScaleX: 0.55,
        minGap: 0.45,
        maxGap: 14.0,
        allowSpace: true,
        spaceWidthRatio: 0.35,
        strokeWidth: 0.26,
        maxLength: 20,
        defaultColor: 'blue',
      },
      chinese: {
        maxScaleFactor: 0.84,
        left: {
          x: 2.6,
          y: 10.9,
          width: 20.4,
          height: 26.2,
          scaleX: 0.80,
          strokeWidth: 0.62,
          defaultColor: 'red',
          maxLength: 1,
        },
        middle: {
          defaultColor: 'blue',
          maxLength: 3,
          layouts: {
            1: {
              boxes: [
                {
                  x: 24.4,
                  y: 16.5,
                  width: 9.2,
                  height: 15.0,
                  scaleX: 0.80,
                  strokeWidth: 0.42,
                },
              ],
            },
            2: {
              boxes: [
                {
                  x: 24.4,
                  y: 11.3,
                  width: 9.2,
                  height: 12.2,
                  scaleX: 0.88,
                  strokeWidth: 0.32,
                },
                {
                  x: 24.4,
                  y: 24.7,
                  width: 9.2,
                  height: 12.4,
                  scaleX: 0.88,
                  strokeWidth: 0.32,
                },
              ],
            },
            3: {
              boxes: [
                {
                  x: 24.4,
                  y: 11.1,
                  width: 9.2,
                  height: 8.0,
                  scaleX: 0.96,
                  strokeWidth: 0.24,
                },
                {
                  x: 24.4,
                  y: 20.1,
                  width: 9.2,
                  height: 8.0,
                  scaleX: 0.96,
                  strokeWidth: 0.24,
                },
                {
                  x: 24.4,
                  y: 29.1,
                  width: 9.2,
                  height: 8.0,
                  scaleX: 0.96,
                  strokeWidth: 0.24,
                },
              ],
            },
          },
        },
        right: {
          x: 35.0,
          y: 10.9,
          width: 20.4,
          height: 26.2,
          scaleX: 0.80,
          strokeWidth: 0.62,
          defaultColor: 'red',
          maxLength: 1,
        },
      },
      sample: {
        english: 'BLMCSS',
        left: '我',
        middle: '呂中',
        right: '愛',
        strokeScale: 1.5,
        colors: {
          english: 'blue',
          left: 'red',
          middle: 'blue',
          right: 'red',
        },
      },
    },

    // 版式 B：參考 assets/love-wife.jpg（上英＋第 2 層中文＋第 3 層中文，兩行字高一致）
    B: {
      id: 'B',
      name: '版式 B（三層橫排：上英＋兩行中文）',
      shortDesc: '上英＋兩行橫排中文',
      diagramImage: 'assets/layout-B.jpeg',
      sampleImage: 'assets/sample-B.svg',
      sampleTitle: 'LOVE WIFE ／ 我最愛 ／ 靚老婆',
      sampleDesc: '三層橫排小巴牌：上方英文最多 12 字含空格，第 2、3 層中文各最多 6 字且等高均分置中。',
      english: {
        marginX: 5.7,
        y: 3.2,
        height: 4.3,
        scaleX: 1.0,
        minScaleX: 0.55,
        minGap: 0.45,
        maxGap: 12.0,
        allowSpace: true,
        spaceWidthRatio: 0.35,
        strokeWidth: 0.26,
        maxLength: 20,
        defaultColor: 'blue',
      },
      chinese: {
        marginX: 4.6,
        maxSize: 13.0,
        row2Y: 10.8,
        row3Y: 24.7,
        rowHeight: 13.1,
        minGap: 0.8,
        scaleX: 1.0,
        refGlyphUnits: 92,
        strokeWidth: 0.34,
        maxLength: 6,
        row2DefaultColor: 'blue',
        row3DefaultColor: 'red',
      },
      sample: {
        english: 'LOVE WIFE',
        row2: '我最愛',
        row3: '靚老婆',
        strokeScale: 1.5,
        colors: {
          english: 'blue',
          row2: 'blue',
          row3: 'red',
        },
      },
    },
  },

  // 輸出檔案與解析度設定（PNG 約為 58×42mm 的 20 倍像素尺寸）
  export: {
    svgFilename: 'minibus-sign.svg',
    pngFilename: 'minibus-sign.png',
    pngScale: 20,
    pngWidth: 1160,
    pngHeight: 840,
    pathDecimals: 3,
  },
};
