"""Puts pictures side by side. grid.py OUT COLS WIDTH files..."""
import sys
from PIL import Image
o, c, w, *f = sys.argv[1:]; c, w = int(c), int(w); ims = [Image.open(x).convert("RGB") for x in f]; h = max(int(i.height * w / i.width) for i in ims); S = Image.new("RGB", (c * w, h * -(-len(f) // c)))
for k, i in enumerate(ims): S.paste(i.resize((w, int(i.height * w / i.width))), (k % c * w, k // c * h))
S.save(o, quality=90)
