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
# Meadow plants: every leaf, stem and flower they use on one shared sheet. What the models never touch is cut away, and the colors are made duller for a cold autumn.
import json
import base64
from PIL import ImageDraw
S = 512; sheet = np.zeros((1024, 2048, 4), np.float32)
def used(m, n=1024):
    d = A / "models" / m; g = json.loads((d / f"{m}.gltf").read_text("utf-8")); bins = [(d / b["uri"]).read_bytes() for b in g["buffers"]]
    def acc(i): a = g["accessors"][i]; v = g["bufferViews"][a["bufferView"]]; t = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[a["componentType"]]; w = {"SCALAR": 1, "VEC2": 2}[a["type"]]; return np.frombuffer(bins[v["buffer"]], t, a["count"] * w, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, w)
    im = Image.new("L", (n, n)); dr = ImageDraw.Draw(im)
    for ms in g["meshes"]:
        for p in ms["primitives"]:
            uv = acc(p["attributes"]["TEXCOORD_0"]) * n; ix = acc(p["indices"]).reshape(-1, 3)
            for t in ix: dr.polygon([tuple(uv[k]) for k in t], fill=255)
    return np.array(im) > 0
def solid(rgb, m): i = nd.distance_transform_edt(~m, return_distances=False, return_indices=True); return rgb[i[0], i[1]]
def plant(m, tx, ty, size, gray, tint, mask=None, src=None):
    rgb = np.array(Image.open(src or A / f"models/{m}/textures/{m}_diff_1k.jpg").convert("RGB")).astype(np.float32)
    if mask is None: a = np.array(Image.open(A / f"alpha/{m}_1k.png").convert("L").resize((1024, 1024))).astype(np.float32) * nd.binary_dilation(used(m), iterations=2)
    else: a = mask(rgb)
    rgb = solid(rgb, nd.binary_erosion(a > 140, iterations=3) | ((a > 140) & ~nd.binary_dilation(nd.binary_erosion(a > 140, iterations=3), iterations=5))); l = rgb @ np.array([.3, .59, .11]); rgb = (rgb + (l[..., None] - rgb) * gray) * np.array(tint)
    put(np.dstack([rgb, a]), tx, ty, size, size)
def put(q, tx, ty, w, h): im = Image.fromarray(np.clip(q, 0, 255).astype(np.uint8)); c = Image.merge("RGB", im.split()[:3]).resize((w, h), Image.LANCZOS); k = im.split()[3].resize((w, h), Image.LANCZOS); sheet[ty:ty + h, tx:tx + w] = np.dstack([np.array(c), np.array(k)])
plant("nettle_plant", 0, 0, S, .3, (.92, .9, .78)); plant("shrub_01", S, 0, S, .42, (.62, .64, .56)); plant("shrub_02", 2 * S, 0, S, .3, (.85, .86, .8)); plant("shrub_03", 3 * S, 0, S, .4, (.72, .66, .56))
plant("shrub_04", 0, S, S, .3, (.72, .74, .66)); plant("dandelion_01", S, S, S, .28, (.8, .78, .7)); plant("weed_plant_02", 2 * S, S, S, .3, (.82, .8, .7))
D = Image.open(A / "models/dandelion_01/textures/dandelion_01_diff_1k.jpg").convert("RGB").crop((595, 10, 805, 250)); k = np.array(Image.open(A / "alpha/dandelion_01_1k.png").convert("L").crop((595, 10, 805, 250))).astype(np.float32); d = solid(np.array(D).astype(np.float32), k > 140); l = d @ np.array([.3, .59, .11]); put(np.dstack([(d + (l[..., None] - d) * .3) * np.array([.8, .74, .66]), k]), S + 292, S + 4, 112, 112)
H = S // 2; X = 3 * S; plant("flower_heliophila", X, S, H, .5, (1.12, 1.1, 1.04)); plant("shrub_sorrel_01", X + H, S, H, .32, (.8, .8, .7))
fir = np.array(img).astype(np.float32); m = fir[..., 3] > 90; fir[..., :3] = solid(fir[..., :3], m) * np.array([.92, .95, .9]); put(fir, X, S + H, H, H)
# Potato leaves in a row (three green, two going yellow), then the skin of a potato, a red berry and a dark one.
P = np.array(Image.open(A / "models/periwinkle_plant/textures/periwinkle_plant_diff_1k.jpg").convert("RGB")).astype(np.float32); row = np.zeros((H, H, 4), np.float32)
def leaf(box, ang, slot, tint):
    c = P[box[1]:box[3], box[0]:box[2]]; k = c.max(2) > 42; lab, n = nd.label(k); k = lab == 1 + int(np.argmax(nd.sum(k, lab, range(1, n + 1)))); k = nd.binary_fill_holes(k); c = solid(c, nd.binary_erosion(k, iterations=2)); l = c @ np.array([.3, .59, .11]); c = (c + (l[..., None] - c) * .3) * np.array(tint)
    q = Image.fromarray(np.dstack([c, k * 255.]).clip(0, 255).astype(np.uint8)).rotate(ang, Image.BICUBIC, expand=True); q = q.crop(q.split()[3].getbbox()); w, h = 48, 176; f = np.array(q.resize((w, h), Image.LANCZOS)).astype(np.float32); f[..., :3] = solid(f[..., :3], f[..., 3] > 170); x = 2 + slot * 51; row[2:2 + h, x:x + w] = f
leaf((325, 810, 635, 1000), 63, 0, (.6, .64, .48)); leaf((615, 810, 910, 1000), 62, 1, (.54, .6, .46)); leaf((590, 270, 780, 375), 80, 2, (.6, .64, .48)); leaf((430, 140, 630, 250), 106, 3, (.5, .48, .36)); leaf((760, 140, 990, 270), 85, 4, (.44, .37, .29))
yy, xx = np.mgrid[0:64, 0:64] / 64.; nz = nd.gaussian_filter(r.random((64, 64)), 1.2, mode="wrap"); nz = (nz - nz.mean()) / nz.std(); big = nd.gaussian_filter(r.random((64, 64)), 6, mode="wrap"); big = (big - big.mean()) / big.std()
def swatch(slot, rgb): row[186:250, 2 + slot * 68:66 + slot * 68] = np.dstack([rgb, np.full((64, 64), 255.)])
skin = np.array([118, 92, 56])[None, None] * (1 + .1 * nz + .14 * big)[..., None]; skin[(nz > 2.1)] *= .5; swatch(0, skin)
for s, c in ((1, (140, 14, 12)), (2, (36, 26, 44))): swatch(s, np.array(c)[None, None] * (.55 + .75 * yy + .06 * nz)[..., None])
put(row, X + H, S + H, H, H)
Image.fromarray(np.clip(sheet, 0, 255).astype(np.uint8)).save(out / "plants.png"); v = Image.new("RGB", (2048, 1024), (110, 90, 120)); q = Image.open(out / "plants.png"); v.paste(q, (0, 0), q); v.save(pathlib.Path("shots/plants/atlas.jpg"))
