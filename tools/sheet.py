import sys; from PIL import Image, ImageDraw
out, cols, *fs = sys.argv[1:]; cols = int(cols); im = [Image.open(f).convert("RGB") for f in fs]; w = 1960 // cols; h = int(w * im[0].height / im[0].width); S = Image.new("RGB", (w * cols, h * -(-len(im) // cols)))
for i, a in enumerate(im): S.paste(a.resize((w, h), Image.LANCZOS), (i % cols * w, i // cols * h)); ImageDraw.Draw(S).text((i % cols * w + 6, i // cols * h + 4), fs[i].split("_", 1)[-1], fill=(255, 220, 90))
S.save(out, quality=88)
