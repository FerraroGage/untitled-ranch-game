"""Builds the fir branch and dry grass cards from scanned twigs and tufts."""
import numpy as np, pathlib
from PIL import Image
from scipy import ndimage as nd
A = pathlib.Path("assets-raw"); out = A / "built"; r = np.random.default_rng(5)
def cut(col, al, box): c = Image.open(col).convert("RGB"); a = Image.open(al).convert("L"); im = c.copy(); im.putalpha(a); return im.crop(box)
T = A / "models/fir_tree_01/textures/fir_tree_01_twig_diff_1k.jpg"; M = A / "alpha/fir_tree_01_twig_alpha_1k.png"
sprigs = [cut(T, M, b) for b in ((315, 400, 665, 795), (645, 455, 985, 855), (662, 35, 965, 378), (192, 42, 428, 320))]
def bleed(im):
    a = np.array(im).astype(np.float32); m = a[..., 3] > 90; i = nd.distance_transform_edt(~m, return_distances=False, return_indices=True); a[..., :3] = a[..., :3][i[0], i[1]]; return Image.fromarray(a.astype(np.uint8))
W, H = 512, 1024; img = Image.new("RGBA", (W, H))
def stamp(s, x, y, ang, scale, dark=1.0):
    w, h = s.size; pad = Image.new("RGBA", (w * 2, h * 2)); pad.paste(s, (w // 2, 0)); k = pad.resize((int(w * 2 * scale), int(h * 2 * scale)), Image.LANCZOS).rotate(ang, Image.BICUBIC)
    if dark != 1: q = np.array(k).astype(np.float32); q[..., :3] *= dark; k = Image.fromarray(q.astype(np.uint8))
    img.alpha_composite(k, (0, 0), (0, 0)) if False else paste(k, int(x - k.width / 2), int(y - k.height / 2))
def paste(k, x, y): layer = Image.new("RGBA", (W, H)); layer.paste(k, (x, y)); img.alpha_composite(layer)
for layer, dark in ((0, .62), (1, .85), (2, 1.0)):
    n = 11
    for i in range(n):
        t = (i + .3 * layer) / n; y = H - 40 - t * (H - 230); reach = np.sin(min(1, t * 2.4 + .25) * np.pi / 2) * (1 - t * .72)
        for side in (-1, 1): stamp(sprigs[r.integers(0, 4)], W / 2 + r.normal(0, 4), y + r.normal(0, 9), -side * (52 + r.normal(0, 9)) , .22 + .42 * reach, dark)
stamp(sprigs[0], W / 2, 190, r.normal(0, 3), .5)
px = np.array(img); spine = slice(200, H); xs = np.arange(W)
for y in range(200, H): w = 1.5 + 5 * (y - 200) / (H - 200); m = np.abs(xs - W / 2) < w; px[y, m] = np.array([58, 43, 30, 255]) * (0.8 + .3 * r.random())
bleed(Image.fromarray(px)).save(out / "fir_branch.png")
G = A / "alpha/grass_medium_01_dry_diff_1k.jpg"; GA = A / "alpha/grass_medium_01_alpha_1k.png"
def clean(im):
    a = np.array(im).astype(np.float32); m = (a[..., 3] > 120) & (a[..., :3].max(2) > 48); lab, n = nd.label(m, np.ones((3, 3))); size = nd.sum(m, lab, range(1, n + 1)); m = lab == 1 + int(np.argmax(size)); m[-10:] &= a[-10:, :, :3].max(2) > 60
    i = nd.distance_transform_edt(~m, return_distances=False, return_indices=True); a[..., :3] = a[..., :3][i[0], i[1]]; a[..., 3] = np.clip(nd.gaussian_filter(m.astype(np.float32), .6) * 1.5, 0, 1) * 255; return Image.fromarray(a.astype(np.uint8))
tufts = [clean(cut(G, GA, b)) for b in ((200, 765, 500, 922), (600, 768, 802, 876), (29, 896, 205, 1012), (243, 899, 510, 1012), (592, 893, 800, 1012))]
sheet = Image.new("RGBA", (1024, 512))
for i in range(4):
    cell = Image.new("RGBA", (512, 256))
    for _ in range(7):
        s = tufts[r.integers(0, 5)]; k = 1.15 * r.uniform(.8, 1.35); q = s.resize((int(s.width * k), int(s.height * k)), Image.LANCZOS); q = q.transpose(Image.FLIP_LEFT_RIGHT) if r.random() < .5 else q; d = np.array(q).astype(np.float32); d[..., :3] *= r.uniform(.75, 1.15); q = Image.fromarray(np.clip(d, 0, 255).astype(np.uint8)); layer = Image.new("RGBA", (512, 256)); layer.paste(q, (int(r.uniform(10, 502 - q.width)), 256 - q.height + 4)); cell.alpha_composite(layer)
    sheet.paste(cell, ((i % 2) * 512, (i // 2) * 256))
bleed(sheet).save(out / "grass.png")
v = Image.new("RGB", (1536, 1024), (90, 110, 130)); v.paste(img, (0, 0), img); v.paste(sheet, (512, 0), sheet); v.save(A / "sheet.jpg")
