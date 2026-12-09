from fontTools.ttLib import TTFont
orig = set(TTFont("Free-HK-Kai_4700-v1.02.ttf").getBestCmap())
sub  = set(TTFont("FreeHKKai-subset.ttf").getBestCmap())
want = {ord(c) for c in open("chars.txt", encoding="utf-8").read() if not c.isspace()}
print("原字型字數:", len(orig))
print("子集字數:", len(sub))
print("原字型沒有的字:", "".join(chr(c) for c in sorted(want - orig)))