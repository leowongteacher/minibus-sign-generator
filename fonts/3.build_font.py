from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen

MAIN = "Free-HK-Kai_4700-v1.02.ttf"
ALT = "TW-Kai-98_1.ttf"

main = TTFont(MAIN)
alt = TTFont(ALT)
main_cmap = main.getBestCmap()
alt_cmap = alt.getBestCmap()

want = {ord(c) for c in open("patch_chars.txt", encoding="utf-8").read() if not c.isspace()}
want |= {ord(c) for c in open("chars.txt", encoding="utf-8").read() if not c.isspace()}
patch = sorted((want - set(main_cmap)) & set(alt_cmap))
none = sorted(want - set(main_cmap) - set(alt_cmap))
print("可補:", len(patch), "字")
print("兩款字型都沒有:", "".join(map(chr, none)))

s = main["head"].unitsPerEm / alt["head"].unitsPerEm
print("縮放比例:", s)

gs = alt.getGlyphSet()
glyf, hmtx = main["glyf"], main["hmtx"]
order = list(main.getGlyphOrder())

for cp in patch:
    src = alt_cmap[cp]
    pen = TTGlyphPen(None)
    gs[src].draw(TransformPen(pen, (s, 0, 0, s, 0, 0)))
    g = pen.glyph()
    name = "twpatch%04X" % cp
    order.append(name)
    main.setGlyphOrder(order)
    glyf[name] = g
    g.recalcBounds(glyf)
    adv = round(alt["hmtx"][src][0] * s)
    hmtx[name] = (adv, getattr(g, "xMin", 0))
    for t in main["cmap"].tables:
        if t.isUnicode():
            t.cmap[cp] = name

main.save("merged.ttf")

opts = subset.Options()
opts.layout_features = []
opts.notdef_outline = True
font = subset.load_font("merged.ttf", opts)
sub = subset.Subsetter(opts)
sub.populate(text=open("chars.txt", encoding="utf-8").read())
sub.subset(font)
subset.save_font(font, "FreeHKKai-subset.ttf", opts)

final = set(TTFont("FreeHKKai-subset.ttf").getBestCmap())
print("最終字數:", len(final))
print("靚 在字庫:", ord("靚") in final)