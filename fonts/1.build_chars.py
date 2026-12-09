import re
files = ["hk_common.txt","hk_districts_mtr.txt","cantonese_chars.txt"]
text = "".join(open(f, encoding="utf-8").read() for f in files)
chars = sorted({c for c in text if not c.isspace()})
open("chars.txt", "w", encoding="utf-8").write("".join(chars))
print(len(chars))