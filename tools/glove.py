"""Turns the jointed base hand (WebXR generic hand, MIT) into a worn leather work glove, and makes a canvas coat sleeve with a knit cuff.
Right hand, wrist at the origin, fingers toward -z, palm toward -y, thumb toward -x. Run tools/glove.mjs afterwards."""
import json, numpy as np, pathlib
from scipy import ndimage as ndi
from skimage.measure import find_contours
from PIL import Image
S = 1.06; T = 1024; d = json.load(open("assets-raw/hand/left.json")); W0 = np.array([-.037, .056, .008]); out = pathlib.Path("assets-raw/built"); img = pathlib.Path("public/tex")
can = lambda p: np.stack([(p[:, 2] - W0[2]), -(p[:, 0] - W0[0]), (p[:, 1] - W0[1])], 1) * S
v = can(np.array(d["v"])); uv = np.array(d["uv"]); F = np.array(d["f"]).reshape(-1, 3)[:, ::-1]; nb = len(d["bones"]); W = np.zeros((len(v), nb)); np.add.at(W, (np.arange(len(v))[:, None], np.array(d["j"], int)), np.array(d["w"]))
capuv = uv[F].mean(1); F = F[~((capuv[:, 0] > .14) & (capuv[:, 0] < .31) & (capuv[:, 1] < .24) & (capuv[:, 1] > .1))]; bp = can(np.array([b["p"] for b in d["bones"]])); bn = [b["name"].replace("-finger", "").replace("phalanx-", "") for b in d["bones"]]; B = dict(zip(bn, bp)); B["wrist"] = np.zeros(3)
# Weld, then one round of Loop subdivision so the outline is round up close. Texture coordinates stay per corner.
_, inv = np.unique(np.round(v, 5), axis=0, return_inverse=True); inv = inv.ravel(); n = inv.max() + 1; P = np.zeros((n, 3)); P[inv] = v; Q = np.zeros((n, nb)); Q[inv] = W; f = inv[F]; fu = uv[F]
edges = {}
for a, b, c in f:
    for p, q, r in ((a, b, c), (b, c, a), (c, a, b)): edges.setdefault((min(p, q), max(p, q)), []).append(r)
E = {e: n + i for i, e in enumerate(edges)}; A = np.concatenate([P, Q], 1); mid = np.array([(A[a] + A[b]) / 2 if len(o) < 2 else .375 * (A[a] + A[b]) + .125 * (A[o[0]] + A[o[1]]) for (a, b), o in edges.items()]); nbr = [[] for _ in range(n)]; rim = [[] for _ in range(n)]
for (a, b), o in edges.items():
    nbr[a].append(b); nbr[b].append(a)
    if len(o) < 2: rim[a].append(b); rim[b].append(a)
new = np.array([.75 * A[i] + .125 * A[rim[i]].sum(0) if len(rim[i]) == 2 else (lambda k, be: (1 - k * be) * A[i] + be * A[nbr[i]].sum(0))(len(nbr[i]), 3 / 16 if len(nbr[i]) == 3 else 3 / (8 * len(nbr[i]))) for i in range(n)]); A = np.concatenate([new, mid]); G = []; U = []
for (a, b, c), t in zip(f, fu):
    ab, bc, ca = (E[(min(p, q), max(p, q))] for p, q in ((a, b), (b, c), (c, a))); x, y, z = t; xy, yz, zx = (x + y) / 2, (y + z) / 2, (z + x) / 2; G += [(a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca)]; U += [(x, xy, zx), (xy, y, yz), (zx, yz, z), (xy, yz, zx)]
G = np.array(G); U = np.array(U); P = A[:, :3]; Q = A[:, 3:]
def normals(P, G):
    N = np.zeros_like(P); g = np.cross(P[G[:, 1]] - P[G[:, 0]], P[G[:, 2]] - P[G[:, 0]]); [np.add.at(N, G[:, i], g) for i in range(3)]; return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)
N = normals(P, G); print("outward", (N * (P - P.mean(0))).sum(1).mean() > 0)
tip = np.min([np.linalg.norm(P - B[k + "-tip"], axis=1) for k in ("thumb", "index", "middle", "ring", "pinky")], 0); P = P + N * (.0013 + .0012 * np.exp(-(tip / .016) ** 2))[:, None]  # leather has thickness, and is roomy at the tips
# Noise helpers in 3D.
rng = np.random.default_rng(11); lat = rng.random((33, 33, 33))
def noise(p, s, o=0): q = (p * s + 7.3 + o * 3.7) % 32; return ndi.map_coordinates(lat, q.T, order=1, mode="wrap")
def fbm(p, s, o=0, k=4): return sum(noise(p, s * 2 ** i, o + i) * .5 ** i for i in range(k)) / sum(.5 ** i for i in range(k)) - .5
# Bake: rest position and normal for every texel.
pos = np.zeros((T, T, 3)); nor = np.zeros((T, T, 3)); hit = np.zeros((T, T), bool)
for t, u in zip(G, U):
    q = u * T - .5; lo = np.maximum(np.floor(q.min(0)).astype(int), 0); hi = np.minimum(np.ceil(q.max(0)).astype(int) + 1, T); xs, ys = np.meshgrid(np.arange(lo[0], hi[0]), np.arange(lo[1], hi[1])); a, b, c = q; D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if abs(D) < 1e-9: continue
    w1 = ((xs - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (ys - a[1])) / D; w2 = ((b[0] - a[0]) * (ys - a[1]) - (xs - a[0]) * (b[1] - a[1])) / D; w0 = 1 - w1 - w2; m = (w0 > -.01) & (w1 > -.01) & (w2 > -.01); pos[ys[m], xs[m]] = w0[m][:, None] * P[t[0]] + w1[m][:, None] * P[t[1]] + w2[m][:, None] * P[t[2]]; nor[ys[m], xs[m]] = w0[m][:, None] * N[t[0]] + w1[m][:, None] * N[t[1]] + w2[m][:, None] * N[t[2]]; hit[ys[m], xs[m]] = True
hit = ndi.binary_closing(hit, iterations=2) | hit; ix = ndi.distance_transform_edt(~hit | (np.abs(pos).sum(2) == 0), return_distances=False, return_indices=True); pos = pos[ix[0], ix[1]]; nor = nor[ix[0], ix[1]]; p = pos.reshape(-1, 3); nn = nor.reshape(-1, 3); back = np.clip(nn[:, 1] * 1.6 + .2, 0, 1)
H = np.zeros(len(p)); dark = np.zeros(len(p)); worn = np.zeros(len(p)); L = lambda a, b: (b - a) / np.linalg.norm(b - a)
warp = np.stack([fbm(p, 55, k) for k in (1, 5, 9)], 1) * .006
def joint(c, ax, wide, amp, lines, both=True):
    """Creases across a finger where it bends."""
    global H, dark, worn; q = p + warp - c; t = q @ ax; r = np.linalg.norm(q - t[:, None] * ax, axis=1); m = np.exp(-(r / .017) ** 4)
    for i in range(lines):
        o = (i - (lines - 1) / 2) * wide + rng.uniform(-.0006, .0006); w = rng.uniform(.0005, .0009); k = m * (.55 + .9 * noise(p, 160, i)) * np.exp(-((i - (lines - 1) / 2) / (lines * .42)) ** 2); g = np.exp(-((t - o) / w) ** 2) * k; H -= amp * g; dark += .55 * g; H += amp * .55 * np.exp(-((t - o - wide * .5) / (w * 1.7)) ** 2) * k
    worn += np.exp(-((np.linalg.norm(q, axis=1) - .008) / .006) ** 2) * back * .5
for k in ("index", "middle", "ring", "pinky"):
    joint(B[k + "-intermediate"], L(B[k + "-proximal"], B[k + "-intermediate"]), .0024, .0007, 6); joint(B[k + "-distal"], L(B[k + "-intermediate"], B[k + "-distal"]), .002, .0005, 4); joint(B[k + "-proximal"], L(B[k + "-metacarpal"], B[k + "-proximal"]), .0036, .0006, 5); c = B[k + "-proximal"]; worn += np.exp(-(np.linalg.norm(p - c - np.array([0, .012, 0]), axis=1) / .012) ** 2) * .9
    a, b = B[k + "-metacarpal"], B[k + "-proximal"]; ax = L(a, b); q = p - a
    if k != "pinky": t = q @ ax; side = np.abs((q - t[:, None] * ax) @ np.array([1., 0, 0]) - .009); m = back * ((t > .012) & (t < np.linalg.norm(b - a) - .006)); g = np.exp(-(side / .0008) ** 2) * m; H += .0007 * g * (.75 + .25 * np.sin(t * 2 * np.pi / .0032)); s2 = np.exp(-((side - .0017) / .0007) ** 2) * m; H -= .0004 * s2; dark += .5 * s2  # raised lines on the back
joint(B["thumb-distal"], L(B["thumb-proximal"], B["thumb-distal"]), .0024, .0006, 5); joint(B["thumb-proximal"], L(B["thumb-metacarpal"], B["thumb-proximal"]), .004, .0008, 5)
# Loose leather: soft wrinkles that run across the hand, stronger near the wrist and thumb web.
def folds(s, st, o): q = p * np.array([s, s, s * st]) + np.stack([fbm(p, 24, o), fbm(p, 24, o + 2), fbm(p, 24, o + 4)], 1) * 2.2; r = 1 - np.abs(2 * noise(q, 1, o) - 1); return r ** 5
near = lambda c, r: np.exp(-(np.linalg.norm(p - c, axis=1) / r) ** 2)
loose = np.clip(.35 + 1.0 * np.exp(-((p[:, 2] + .004) / .022) ** 2) + .9 * near((B["thumb-proximal"] + B["index-metacarpal"]) / 2, .03), 0, 1.5); w1 = folds(46, 2.1, 1); w2 = folds(95, 1.6, 6); H -= loose * (.0011 * w1 + .00045 * w2); dark += loose * (.3 * w1 + .16 * w2); H += .0009 * fbm(p, 60, 3) + .0003 * fbm(p, 240, 4)
H = H.reshape(T, T); dark = dark.reshape(T, T); worn = worn.reshape(T, T)
# Side seams follow the edge of each texture island, which runs down the sides of the fingers.
isl = hit.copy(); lab, k = ndi.label(isl); arc = np.zeros((T, T)); edge = np.zeros((T, T), bool)
for c in find_contours(np.pad(ndi.binary_erosion(isl, iterations=1).astype(float), 1), .5): c = c - 1; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; i = np.clip(np.round(c).astype(int), 0, T - 1); edge[i[:, 0], i[:, 1]] = True; arc[i[:, 0], i[:, 1]] = s
D, ij = ndi.distance_transform_edt(~edge, return_indices=True); arc = arc[ij[0], ij[1]]; wrist = np.clip((.012 - pos[..., 2]) / .006, 0, 1); lip = np.exp(-(D / 4.2) ** 2) * wrist; gro = np.exp(-((D - 8.5) / 2.6) ** 2) * wrist; H += .0011 * lip - .0008 * gro; st = np.exp(-((D - 8.5) / 1.35) ** 2) * wrist * np.clip(np.sin(arc * 2 * np.pi / 11) * 3 + 1.2, 0, 1); H += .0007 * st; dark += .75 * gro * (1 - st) + .25 * lip
gp = fbm(p, 38, 8).reshape(T, T); gf = fbm(p, 300, 2, 3).reshape(T, T); blot = np.clip(fbm(p, 22, 12, 5).reshape(T, T) * 3.2, 0, 1); tipd = np.min([np.linalg.norm(p - B[k + "-tip"], axis=1) for k in ("thumb", "index", "middle", "ring", "pinky")], 0).reshape(T, T); palm = np.clip(-nor[..., 1], 0, 1); grime = np.clip(.75 * np.exp(-(tipd / .02) ** 2) + .4 * palm + .55 * blot, 0, 1)[..., None]
base = np.array([.27, .165, .088]); C = np.broadcast_to(base, (T, T, 3)) * (1 + .5 * gp + .42 * gf)[..., None]; C = C + np.clip(worn, 0, 1)[..., None] * np.array([.15, .115, .08]) * (.6 + .8 * (gf[..., None] + .5)); C = C * (1 - grime * .62 * np.array([.9, 1, 1.05])); C = C * (1 - np.clip(dark, 0, 1) * .62)[..., None]; C = C * (1 - st[..., None]) + np.array([.42, .36, .26]) * (1 - grime * .5) * st[..., None]
def save(name, c): Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).save(img / name, quality=88, method=6)
srgb = lambda c: np.where(c < .0031, c * 12.92, 1.055 * np.clip(c, 1e-6, None) ** (1 / 2.4) - .055)
C = np.clip(C, .004, 1); k = ndi.distance_transform_edt(~hit, return_distances=False, return_indices=True); C = C[k[0], k[1]]; H = H[k[0], k[1]]; save("glove_color.webp", srgb(C))
px = np.median(np.linalg.norm(np.diff(pos, axis=1), axis=2)[hit[:, 1:] & hit[:, :-1]]); gy, gx = np.gradient(ndi.gaussian_filter(H, .7) / px); save("glove_normal.webp", np.stack([-gx, gy, np.ones_like(gx)], -1) / np.sqrt(gx ** 2 + gy ** 2 + 1)[..., None] * .5 + .5); print("texel mm", px * 1000, "slope", np.abs(gx).max())
key = np.concatenate([G.reshape(-1, 1), np.round(U.reshape(-1, 2), 5)], 1); q, first, back_ = np.unique(key, axis=0, return_index=True, return_inverse=True); vi = G.reshape(-1)[first]; N = normals(P, G); w = Q[vi]; j = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, j, 1); ww /= ww.sum(1, keepdims=True)
order = ["wrist"] + [k + s for k in ("thumb", "index", "middle", "ring", "pinky") for s in ("-metacarpal", "-proximal", "-intermediate", "-distal") if k + s in B]; remap = np.array([order.index(b) if b in order else order.index(b.replace("-tip", "-distal")) for b in bn]); parent = lambda b: None if b == "wrist" else "wrist" if b.endswith("metacarpal") else order[order.index(b) - 1]
json.dump(dict(v=P[vi].tolist(), n=N[vi].tolist(), uv=U.reshape(-1, 2)[first].tolist(), f=back_.reshape(-1).tolist(), j=remap[j].tolist(), w=ww.tolist(), bones=[dict(name=b, parent=parent(b), head=B[b].tolist()) for b in order], tips={k: B[k + "-tip"].tolist() for k in ("thumb", "index", "middle", "ring", "pinky")}), open(out / "glove.json", "w")); print("glove", len(vi), len(G))

# The sleeve: a heavy canvas tube with folds, a stitched hem and a knit cuff coming out of it.
Tw, Th = 1024, 1024; th = (np.arange(Tw) + .5) / Tw * 2 * np.pi; zz = (np.arange(Th) + .5) / Th; Z0, Z1 = .018, .40; z = Z0 + zz * (Z1 - Z0); TH, ZZ = np.meshgrid(th, z); R = lambda z: .0405 + .024 * np.clip((z - Z0) / .3, 0, 1) ** .8; r = np.random.default_rng(4); h = np.zeros((Th, Tw)); circ = np.stack([np.cos(TH) * .05, np.sin(TH) * .05, ZZ], -1).reshape(-1, 3)
wob = fbm(circ, 26, 3).reshape(Th, Tw); wob2 = fbm(circ, 40, 9).reshape(Th, Tw)
for i in range(46):
    t0 = r.uniform(0, 2 * np.pi); z0 = Z0 + .045 + r.beta(1.1, 1.5) * .31; tilt = r.choice([-1, 1]) * r.uniform(.12, .75); ln = r.uniform(.028, .06); wd = r.uniform(.0042, .0085); amp = r.uniform(.0022, .0056); dt = (TH - t0 + np.pi) % (2 * np.pi) - np.pi; x = dt * R(z0); y = ZZ - z0; a = x * np.cos(tilt) + y * np.sin(tilt); b = -x * np.sin(tilt) + y * np.cos(tilt) + wob * .016 + a * a * r.uniform(-5, 5); g = np.exp(-np.abs(a / ln) ** 2.6) * np.where(b > 0, np.exp(-(b / wd) ** 2), np.exp(-(b / (wd * 1.9)) ** 2)) * amp; h = np.log(np.exp(h * 900) + np.exp(g * 900) - 1) / 900
h += wob * .0045 + wob2 * .0016; hem = np.clip((Z0 + .034 - ZZ) / .002, 0, 1); h = h * (1 - hem * .85) + hem * .0016 + np.exp(-((ZZ - Z0 - .001) / .003) ** 2) * .0012; cr = np.zeros_like(h); sti = np.zeros_like(h)
for s in (.006, .028, .0315): sti += np.exp(-((ZZ - Z0 - s) / .00055) ** 2) * np.clip(np.sin(TH * 120) * 3 + 1, 0, 1); cr += np.exp(-((ZZ - Z0 - s) / .0016) ** 2)
sx = (TH - 4.3) * .05; seam = np.exp(-(sx / .0016) ** 2); h += seam * .0011 - .0007 * cr + .0004 * sti; puck = np.clip(np.sin(TH * 34 + wob * 30), 0, 1) * np.exp(-((ZZ - Z0 - .036) / .006) ** 2) * .0011; h += puck
low = ndi.gaussian_filter(h, (7, 9), mode=("nearest", "wrap")); res = h - low; ry = (Z1 - Z0) / Th; rx = 2 * np.pi * .052 / Tw; gy = np.gradient(ndi.gaussian_filter(res, .8, mode=("nearest", "wrap")), axis=0) / ry; gx = (np.roll(res, -1, 1) - np.roll(res, 1, 1)) / 2 / rx
cav = np.clip((ndi.gaussian_filter(h, (16, 20), mode=("nearest", "wrap")) - h) / .0022, 0, 1); ridge = np.clip((h - ndi.gaussian_filter(h, (12, 15), mode=("nearest", "wrap"))) / .0018, 0, 1); dirt = np.clip(fbm(circ, 30, 14, 5).reshape(Th, Tw) * 2.6 + .8 * np.exp(-(ZZ - Z0) / .035), 0, 1); shade = (1 - .5 * cav) * (1 - .4 * dirt) * (1 + .3 * ridge) * (1 - .35 * np.clip(cr - sti, 0, 1)) + .25 * sti
Image.fromarray((np.clip(np.stack([(-gx) * .5 / np.sqrt(gx ** 2 + gy ** 2 + 1) + .5, gy * .5 / np.sqrt(gx ** 2 + gy ** 2 + 1) + .5, np.clip(shade * .62, 0, 1)], -1), 0, 1) * 255).astype(np.uint8)).save(img / "sleeve.webp", quality=90, method=6)
def tube(nt, nz, rad, za, zb, uvy, ell):
    vs, us, fs = [], [], []
    for i in range(nz + 1):
        for k in range(nt + 1): a = 2 * np.pi * k / nt; zc = za + (zb - za) * i / nz; q = rad(a, zc); vs.append((np.cos(a) * q * ell[0], np.sin(a) * q * ell[1], zc)); us.append((k / nt, uvy(zc)))
    for i in range(nz):
        for k in range(nt): a = i * (nt + 1) + k; b = a + nt + 1; fs += [(a, a + 1, b), (a + 1, b + 1, b)]
    return np.array(vs), np.array(us), np.array(fs)
samp = lambda a, zc: low[int(np.clip((zc - Z0) / (Z1 - Z0) * Th, 0, Th - 1)), int(a / (2 * np.pi) * Tw) % Tw]
v1, u1, f1 = tube(56, 64, lambda a, zc: R(zc) + samp(a, zc) * 1.25, Z0, Z1, lambda zc: (zc - Z0) / (Z1 - Z0), (1.08, .93)); v2, u2, f2 = tube(56, 3, lambda a, zc: R(Z0) - .0002 - .006 * np.clip((zc - Z0) / .01, 0, 1), Z0 + .028, Z0, lambda zc: .012, (1.08, .93)); v3, u3, f3 = tube(56, 10, lambda a, zc: 1.0 * (.0262 + .0032 * np.clip((zc + .012) / .05, 0, 1) + .0011 * np.exp(-((zc + .012) / .003) ** 2)), -.012, .05, lambda zc: 2 + (zc + .012) / .062, (1.12, .78)); v3 += np.array([.002, .001, 0])
vs = np.concatenate([v1, v2, v3]); fs = np.concatenate([f1, f2 + len(v1), f3 + len(v1) + len(v2)]); us = np.concatenate([u1, u2, u3]); wrap = lambda k0, nt, nz: [(k0 + i * (nt + 1), k0 + i * (nt + 1) + nt) for i in range(nz + 1)]; N = np.zeros_like(vs); g = np.cross(vs[fs[:, 1]] - vs[fs[:, 0]], vs[fs[:, 2]] - vs[fs[:, 0]]); [np.add.at(N, fs[:, i], g) for i in range(3)]
for a, b in wrap(0, 56, 64) + wrap(len(v1), 56, 3) + wrap(len(v1) + len(v2), 56, 10): N[a] = N[b] = N[a] + N[b]
N /= np.linalg.norm(N, axis=1, keepdims=True); o = (N[:len(v1), :2] * v1[:, :2]).sum(1).mean(); print("sleeve out", o)
json.dump(dict(v=vs.tolist(), n=N.tolist(), uv=us.tolist(), f=fs.reshape(-1).tolist()), open(out / "sleeve.json", "w")); print("sleeve", len(vs), len(fs))
