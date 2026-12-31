"""Original characters, sculpted as signed-distance shapes, meshed, painted and weighted to bones."""
import numpy as np, json, pathlib, sys
try: from skimage.measure import marching_cubes
except ImportError: from nets import marching_cubes
V = lambda *a: np.array(a, np.float32)
class Sculpt:
    def __init__(s): s.ops = []; s.paint = []
    def cone(s, a, b, ra, rb, k=.02, sub=False): s.ops.append(("c", V(*a), V(*b), ra, rb, k, sub)); return s
    def ell(s, c, r, k=.02, sub=False, rot=0): s.ops.append(("e", V(*c), V(*r), rot, 0, k, sub)); return s
    def both(s, f, *p, **kw):
        for m in (1, -1): getattr(s, f)(*[tuple([q[0] * m, *q[1:]]) if isinstance(q, tuple) and not kw.get("raw") and i in kw.get("pts", (0, 1)) else q for i, q in enumerate(p)], **{a: b for a, b in kw.items() if a not in ("raw", "pts")})
        return s
    def field(s, P, op):
        t, a, b, ra, rb, k, sub = op
        if t == "c":
            ab = b - a; h = np.clip(((P - a) @ ab) / max(1e-9, ab @ ab), 0, 1); return np.linalg.norm(P - a - h[..., None] * ab, axis=-1) - (ra + (rb - ra) * h)
        q = P - a
        if ra: c, n = np.cos(ra), np.sin(ra); q = np.stack([q[..., 0], q[..., 1] * c - q[..., 2] * n, q[..., 1] * n + q[..., 2] * c], -1)
        l = np.linalg.norm(q / b, axis=-1); return (l - 1) * b.min() * np.clip(np.linalg.norm(q, axis=-1) / (l * b.min() + 1e-6), 1, 1.8)
    def mesh(s, lo, hi, step):
        lo, hi = V(*lo), V(*hi); n = np.ceil((hi - lo) / step).astype(int) + 1; ax = [lo[i] + np.arange(n[i]) * step for i in range(3)]; D = np.full(n, .25, np.float32)
        for op in s.ops:
            t, a, b, ra, rb, k, sub = op; m = k * 2 + .03; l, h = (np.minimum(a - ra, b - rb), np.maximum(a + ra, b + rb)) if t == "c" else (a - b.max(), a + b.max())
            i0 = np.clip(np.floor((l - m - lo) / step).astype(int), 0, n); i1 = np.clip(np.ceil((h + m - lo) / step).astype(int) + 1, 0, n)
            if (i1 <= i0).any(): continue
            sl = tuple(slice(p, q) for p, q in zip(i0, i1)); P = np.stack(np.meshgrid(*[ax[i][sl[i]] for i in range(3)], indexing="ij"), -1); d = s.field(P, op); c = D[sl]
            if sub: hh = np.clip(.5 - .5 * (c + d) / k, 0, 1); D[sl] = c + (-d - c) * hh + k * hh * (1 - hh)
            else: hh = np.clip(.5 + .5 * (d - c) / k, 0, 1); D[sl] = d + (c - d) * (1 - hh) * 1.0 - k * hh * (1 - hh) if False else c + (d - c) * np.clip(.5 + .5 * (c - d) / k, 0, 1) - k * (lambda w: w * (1 - w))(np.clip(.5 + .5 * (c - d) / k, 0, 1))
        v, f, nn, _ = marching_cubes(D, 0, spacing=(step,) * 3, gradient_direction='ascent'); a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; g = np.cross(b - a, c - a); N = np.zeros_like(v); [np.add.at(N, f[:, i], g) for i in range(3)]; out = np.median(np.einsum('ij,ij->i', N[v[:, 1].argsort()[-50:]], np.tile([[0, 1, 0]], (50, 1)))) > 0; return v + lo, f if out else f[:, ::-1], N if out else -N, D
def seg(P, a, b): ab = b - a; h = np.clip(((P - a) @ ab) / max(1e-9, ab @ ab), 0, 1); return np.linalg.norm(P - a - h[:, None] * ab, axis=1)
def weights(v, bones, power=5):
    names = list(bones); d = np.stack([seg(v, V(*bones[n][1]), V(*bones[n][2])) * bones[n][3] for n in names], 1); w = 1 / (d + .012) ** power
    for i, n in enumerate(names):
        if n.endswith("L"): w[v[:, 0] < -.005, i] = 0
        if n.endswith("R"): w[v[:, 0] > .005, i] = 0
    j = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, j, 1); return j, ww / ww.sum(1, keepdims=True), names
def save(name, v, f, n, c, bones=None):
    out = pathlib.Path("assets-raw/built"); d = dict(v=np.round(v, 5).ravel().tolist(), f=f.ravel().tolist(), n=np.round(n, 4).ravel().tolist(), c=np.round(c, 4).ravel().tolist())
    if bones: j, w, names = weights(v, bones); d.update(j=j.ravel().tolist(), w=np.round(w, 4).ravel().tolist(), bones=[dict(name=k, parent=bones[k][0], head=bones[k][1]) for k in names])
    (out / f"{name}.json").write_text(json.dumps(d)); print(name, len(v), "verts", len(f), "tris", v.min(0).round(2), v.max(0).round(2))
def norm(n): return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)
def near(v, p, r): return np.clip(1 - np.linalg.norm(v - V(*p), axis=1) / r, 0, 1)[:, None]

def player():
    s = Sculpt(); c, e, B = s.cone, s.ell, s.both
    e((0, .98, 0), (.2, .16, .16), .05); 
    for i, (y, w, d) in enumerate([(.86, .235, .19), (.99, .23, .185), (1.12, .235, .185), (1.25, .24, .185), (1.38, .235, .175)]): e((0, y, .005), (w, .082, d), .022)  # quilted coat
    e((0, 1.47, .01), (.215, .07, .15), .04); c((0, .8, -.185), (0, 1.46, -.165), .012, .012, .01)
    B("ell", (.205, 1.43, .01), (.09, .085, .09), k=.035, pts=(0,))
    for t in (0, .33, .66, 1): B("ell", (.235 + .085 * t, 1.36 - .2 * t, .012), (.078 - .008 * t, .06, .078 - .008 * t), k=.018, pts=(0,))
    for t in (0, .33, .66, 1): B("ell", (.335 + .055 * t, 1.09 - .2 * t, -.0 - .03 * t), (.066 - .01 * t, .055, .066 - .01 * t), k=.016, pts=(0,))
    B("cone", (.395, .855, -.035), (.4, .83, -.037), .056, .054, k=.008); B("ell", (.408, .775, -.045), (.043, .062, .036), k=.012, pts=(0,))
    for dx in (-.026, -.008, .01, .027): B("cone", (.412 + dx, .735, -.05 + abs(dx) * .3), (.416 + dx * 1.05, .672, -.072), .0145, .013, k=.007)
    B("cone", (.385, .775, -.07), (.378, .725, -.1), .016, .0135, k=.01)
    B("cone", (.1, .84, 0), (.112, .5, -.01), .105, .082, k=.03); B("cone", (.112, .5, -.01), (.115, .27, .012), .08, .078, k=.03); B("cone", (.115, .3, .01), (.115, .1, .02), .074, .066, k=.012); B("cone", (.115, .062, .03), (.122, .055, -.115), .062, .055, k=.02); B("cone", (.115, .018, .05), (.122, .018, -.13), .05, .05, k=.004)
    # Hood, mask, lenses, filter.
    e((0, 1.665, .022), (.142, .162, .15), .03); e((0, 1.54, .03), (.15, .07, .13), .04); e((0, 1.655, -.115), (.098, .118, .08), .02, True); e((0, 1.65, -.045), (.092, .118, .09), .012)
    for a in np.linspace(0, 2 * np.pi, 19)[:-1]: b = a + 2 * np.pi / 18; c((np.sin(a) * .108, 1.66 + np.cos(a) * .128, -.105 + .012 * np.cos(a)), (np.sin(b) * .108, 1.66 + np.cos(b) * .128, -.105 + .012 * np.cos(b)), .021, .021, .012)
    B("cone", (.041, 1.685, -.11), (.047, 1.686, -.147), .034, .034, k=.006); B("cone", (.045, 1.6855, -.14), (.05, 1.687, -.165), .026, .026, k=.003, sub=True); c((0, 1.612, -.12), (0, 1.597, -.16), .037, .034, .01); c((0, 1.597, -.165), (0, 1.578, -.212), .047, .047, .004); c((0, 1.582, -.206), (0, 1.572, -.232), .03, .03, .003, True)
    # Pack.
    e((0, 1.22, .235), (.165, .22, .1), .02); c((-.13, 1.45, .235), (.13, 1.45, .235), .06, .06, .012); e((0, 1.12, .325), (.1, .09, .04), .012); B("cone", (.13, 1.45, .14), (.135, 1.47, -.09), .018, .018, k=.006); B("cone", (.135, 1.47, -.09), (.15, 1.1, -.17), .018, .018, k=.006)
    v, f, n, _ = s.mesh((-.52, -.05, -.27), (.52, 1.87, .4), .0085 if len(sys.argv) < 3 else .013)
    x, y, z = v.T; ax = np.abs(x); C = np.tile(V(.8, .8, .8), (len(v), 1)); coat = np.ones(len(v), np.float32)
    def put(m, col): C[m] = col; coat[m] = 0
    put((y < .82) & (ax < .3), (.075, .08, .095)); put((y < .3) & (ax < .3), (.07, .05, .035)); put((y < .035) & (ax < .3), (.02, .02, .02)); put((ax > .33) & (y < .842), (.055, .05, .045))
    mask = (np.hypot(x / .098, (y - 1.65) / .122) < 1) & (z < -.075) & (y > 1.5); put(mask, (.045, .047, .045)); put((np.hypot(x, (y - 1.59)) < .055) & (z < -.155), (.13, .135, .12)); lens = (np.hypot(ax - .048, y - 1.686) < .0275) & (z < -.125); put(lens, (.012, .014, .016)); put((z > .15) & (y > .98) & (y < 1.53) & (ax < .2), (.16, .15, .105)); put((ax > .1) & (ax < .17) & (z < -.0) & (y > 1.08) & (y < 1.5) & (np.abs(ax - (.135 + np.clip(1.47 - y, 0, 1) * .04)) < .017) & (z < -.12), (.1, .09, .06))
    put((ax < .0125) & (z < -.17) & (y > .78) & (y < 1.45), (.12, .11, .1))
    bones = {"hips": (None, (0, .92, 0), (0, 1.0, 0), .8), "spine": ("hips", (0, 1.05, 0), (0, 1.2, 0), .75), "chest": ("spine", (0, 1.25, 0), (0, 1.45, 0), .7), "head": ("chest", (0, 1.54, 0), (0, 1.75, 0), .6)}
    for m, q in ((1, "L"), (-1, "R")): bones.update({"arm" + q: ("chest", (m * .215, 1.43, .01), (m * .32, 1.14, .01), 1), "fore" + q: ("arm" + q, (m * .335, 1.1, 0), (m * .395, .86, -.03), 1), "hand" + q: ("fore" + q, (m * .4, .83, -.037), (m * .415, .7, -.06), 1), "thigh" + q: ("hips", (m * .105, .86, 0), (m * .112, .55, -.01), .9), "shin" + q: ("thigh" + q, (m * .112, .49, -.01), (m * .115, .15, .015), 1), "foot" + q: ("shin" + q, (m * .115, .09, .02), (m * .122, .04, -.14), 1)})
    save("player", v, f, norm(n), np.concatenate([C, coat[:, None]], 1), bones)

def hand():
    """A gloved right hand closed around a grip along z, with the coat sleeve. Wrist at the origin, pointing to -z."""
    s = Sculpt(); c, e = s.cone, s.ell; e((0, 0, -.045), (.043, .024, .055), .02); c((0, .0, .03), (0, 0, -.01), .034, .032, .02)
    for i in range(4):  # fingers wrap down and under
        x = -.031 + i * .0205; z = -.088 - (.006 if i in (1, 2) else 0); a = (x, .006, z); b = (x + .001, -.018, z - .024); d = (x + .002, -.046, z - .012); g = (x + .002, -.05, z + .012); c(a, b, .0118, .0112, .006); c(b, d, .0112, .0104, .004); c(d, g, .0104, .0098, .004); c((x, .004, -.05), a, .011, .0118, .01)
    c((-.032, -.004, -.03), (-.05, -.022, -.058), .0145, .013, .012); c((-.05, -.022, -.058), (-.034, -.042, -.082), .013, .0115, .005)
    for i, (z, r) in enumerate([(.055, .053), (.1, .058), (.15, .06), (.2, .064), (.255, .067), (.31, .07)]): e((0, .0 - i * .002, z), (r, r * .93, .036), .012)
    c((0, 0, .03), (0, 0, .042), .047, .047, .004); v, f, n, _ = s.mesh((-.09, -.09, -.135), (.09, .09, .35), .0027); C = np.tile(V(.06, .052, .045), (len(v), 1)); coat = (v[:, 2] > .026).astype(np.float32); C[coat > 0] = .8; r = np.sin(v[:, 0] * 400) * np.sin(v[:, 2] * 380); C *= 1 + .1 * r[:, None]; save("hand", v, f, norm(n), np.concatenate([C, coat[:, None]], 1))
def deer():
    """A dead deer lying on its side. x is its length, y is up."""
    s = Sculpt(); c, e = s.cone, s.ell
    e((0, .17, 0), (.44, .165, .23), .05); e((-.36, .17, .03), (.22, .15, .19), .08); e((.34, .165, -.02), (.22, .15, .2), .08); c((.45, .16, -.1), (.78, .12, -.32), .1, .058, .06); c((.78, .11, -.33), (.92, .085, -.3), .07, .055, .03); c((.92, .08, -.3), (1.06, .055, -.24), .05, .028, .03)
    for a, b in (((.79, .16, -.37), (.7, .22, -.44)), ((.82, .06, -.38), (.74, .03, -.48))): c(a, b, .022, .008, .02)
    for x0, y, x1, z1, x2, z2 in ((.38, .2, .52, .34, .36, .6), (.34, .08, .62, .3, .66, .6), (-.44, .2, -.3, .36, -.55, .62), (-.42, .08, -.18, .34, -.34, .66)): c((x0, y, .08), (x1, y * .8, z1), .062, .034, .05); c((x1, y * .8, z1), (x2, .045, z2), .026, .017, .02); c((x2, .045, z2), (x2 + .05, .03, z2 + .07), .02, .016, .01)
    c((-.55, .16, -.02), (-.66, .12, -.05), .04, .015, .03); e((.02, .3, .12), (.2, .09, .12), .05, True)
    for i in range(6): x = -.12 + i * .055; c((x, .29, -.02), (x + .015, .2, .2), .009, .008, .01)
    v, f, n, _ = s.mesh((-.75, -.05, -.55), (1.15, .45, .8), .0085); C = np.tile(V(.20, .135, .082), (len(v), 1)); r = np.random.default_rng(5); C *= 1 + .16 * np.sin(v[:, :1] * 41 + 3 * np.sin(v[:, 2:] * 23)); w = np.clip(1.25 - np.linalg.norm((v - V(.02, .26, .12)) / V(.27, .16, .19), axis=1), 0, 1)[:, None]; w = np.clip(w * 2, 0, 1); C = C * (1 - w) + V(.075, .008, .006) * w; b = np.clip((v[:, 2] - .1) * 3, 0, .5)[:, None]; C = C * (1 - b) + V(.26, .21, .16) * b
    save("deer", v, f, norm(n), np.concatenate([C, np.ones((len(v), 1))], 1))
class Beast(Sculpt):
    """Adds lofts: smooth bodies given by their outline at stations along an axis, each with its own top, bottom and half width."""
    def loft(s, o, a, u, rows, k=.02, sub=False):
        from nets import PchipInterpolator as P
        a = V(*a); a = a / np.linalg.norm(a); u = V(*u); u = u - a * (u @ a); u /= np.linalg.norm(u); R = np.array(rows, float); d = dict(o=V(*o), a=a, u=u, w=np.cross(a, u), t0=R[0, 0], t1=R[-1, 0], f=[P(R[:, 0], R[:, i]) for i in range(1, 5)])
        pts = np.concatenate([d["o"] + a * r[0] + u * h + d["w"] * w for r in R for h in (r[1] + r[2], r[1] - r[3]) for w in (r[4], -r[4])]).reshape(-1, 3); lo, hi = pts.min(0), pts.max(0); s.ops.append(("l", (lo + hi) / 2, (hi - lo) / 2 + .001, d, 0, k, sub)); return s
    def pair(s, o, a, u, rows, k=.02, sub=False):
        for m in (1, -1): s.loft((o[0] * m, *o[1:]), (a[0] * m, *a[1:]), (u[0] * m, *u[1:]), [(r[0], r[1], r[2], r[3], r[4]) for r in rows], k, sub)
        return s
    def field(s, P, op):
        if op[0] != "l": return super().field(P, op)
        d = op[3]; q = P - d["o"]; t = q @ d["a"]; y = q @ d["u"]; x = q @ d["w"]; tc = np.clip(t, d["t0"], d["t1"]); g = np.linspace(d["t0"], d["t1"], 200); cy, up, dn, rx = [np.interp(tc, g, f(g)).astype(np.float32) for f in d["f"]]; y = y - cy; ry = np.where(y > 0, up, dn); l = np.sqrt((x / rx) ** 2 + (y / ry) ** 2) + 1e-6; e = (l - 1) * l / (np.sqrt((x / rx ** 2) ** 2 + (y / ry ** 2) ** 2) + 1e-6); e = np.maximum(e, -np.minimum(rx, ry)); over = np.abs(t - tc); return np.where(over > 0, np.hypot(np.maximum(e, 0), over) + np.minimum(e, 0) * (over < .002), e)
def hold(v, bones, power=3.6):
    """Weights measured from the surface of each bone's flesh instead of its middle, so a belly does not follow a leg."""
    names = list(bones); d = np.stack([np.maximum(seg(v, V(*bones[n][1]), V(*bones[n][2])) - bones[n][3], 0) for n in names], 1); size = bones[names[0]][4]; w = 1 / (d + .06 * size) ** power
    for i, n in enumerate(names):
        if n.endswith("L"): w[:, i] *= np.clip(v[:, 0] / (.02 * size) + .35, 0, 1)
        if n.endswith("R"): w[:, i] *= np.clip(-v[:, 0] / (.02 * size) + .35, 0, 1)
        if len(bones[n]) > 5: w[:, i] *= bones[n][5](v)
    j = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, j, 1); ww = ww / ww.sum(1, keepdims=True); ww[ww < .04] = 0; return j, ww / ww.sum(1, keepdims=True), names
def ramp(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def grain(v, seed, lo, hi, n=9):
    r = np.random.default_rng(seed); return sum(np.sin(v @ (lambda d: d / np.linalg.norm(d))(r.normal(size=3)) * r.uniform(lo, hi) + r.uniform(0, 6)) for _ in range(n)) / n ** .5
def keep(name, v, f, n, C, bones=None, warp=None):
    """Saves like the others, plus stretched positions that make the simplifier spend more triangles where it matters."""
    save(name, v, f, n, C); p = pathlib.Path("assets-raw/built") / f"{name}.json"; d = json.loads(p.read_text())
    if bones: j, w, names = hold(v, bones); d.update(j=j.ravel().tolist(), w=np.round(w, 4).ravel().tolist(), bones=[dict(name=k, parent=bones[k][0], head=bones[k][1]) for k in names])
    if warp is not None: d["p"] = np.round(warp, 5).ravel().tolist()
    p.write_text(json.dumps(d))

def rake():
    """Pale, hairless, starved. Something between a man and a dog that has crawled for a very long time. It faces -z."""
    s = Beast(); c, e, B = s.cone, s.ell, s.both; X = (0, 0, 1)
    # Trunk: outline read up along the spine. height, middle, back, front, half width. Deep chest, nothing below it.
    T = [(.90, .010, .030, .030, .040), (.95, .010, .066, .058, .082), (1.0, .010, .078, .060, .098), (1.05, .014, .072, .046, .088), (1.10, .020, .062, .036, .070), (1.17, .026, .062, .040, .063), (1.24, .026, .070, .068, .080), (1.31, .022, .080, .098, .106), (1.39, .018, .088, .112, .124), (1.47, .018, .092, .106, .126), (1.54, .022, .086, .084, .106), (1.59, .026, .066, .060, .074), (1.63, .024, .03, .03, .03)]
    s.loft((0, 0, 0), (0, 1, 0), X, [(y, m, b, f, w) for y, m, b, f, w in T], .03); R = np.array(T)
    def skin(y, a, out=0):
        m, b, f, w = [np.interp(y, R[:, 0], R[:, i]) for i in (1, 2, 3, 4)]; z = np.cos(a); return (float(np.sin(a) * (w + out)), float(y), float(m + z * ((b if z > 0 else f) + out)))
    for i in range(9):  # ribs run down and forward, and stop at an arch over the empty belly
        y = 1.572 - i * .040; last = [2.86, 2.86, 2.84, 2.8, 2.72, 2.6, 2.42, 2.15, 1.75][i]; P = [skin(y - .066 * (1 - np.cos(a)) * (.75 + i * .05), a, -.0035) for a in np.linspace(.32, last, 11)]
        for j, (p, q) in enumerate(zip(P, P[1:])): B("cone", p, q, .0088, .0088 if j < 9 else .006, k=.012)
    c((0, 1.535, -.052), (0, 1.36, -.092), .012, .009, .022); e((0, 1.17, -.075), (.075, .10, .045), .04, True)
    B("cone", (.046, .975, .040), (.092, 1.046, -.020), .020, .0155, k=.045); B("ell", (.055, .95, .055), (.05, .06, .042), k=.04, pts=(0,)); e((0, .955, .095), (.010, .04, .03), .02, True)
    for i in range(19):  # every knuckle of the spine shows
        t = i / 18; y = 1.0 + t * .66; z = float(np.interp(y, R[:, 0], R[:, 1] + R[:, 2])) if y < 1.56 else float(np.interp(y, [1.56, 1.66], [.104, .050])); e((0, y, z - .001), (.0085 + .003 * np.sin(t * 3.1), .0105, .0135 + .006 * np.sin(t * 3.1)), .014)
    B("cone", (.045, 1.385, .098), (.080, 1.545, .098), .013, .015, k=.018); B("cone", (.080, 1.545, .098), (.165, 1.578, .035), .013, .013, k=.02); B("cone", (.045, 1.385, .098), (.125, 1.50, .070), .010, .012, k=.02); B("ell", (.074, 1.48, .092), (.034, .062, .014), k=.02, pts=(0,)); B("ell", (.120, 1.535, .012), (.060, .045, .060), k=.05, pts=(0,))
    B("cone", (.012, 1.553, -.052), (.085, 1.580, -.050), .0095, .0088, k=.012); B("cone", (.085, 1.580, -.050), (.172, 1.584, .002), .0088, .0125, k=.014); B("ell", (.062, 1.603, -.016), (.034, .016, .024), k=.022, sub=True, pts=(0,)); B("ell", (.080, 1.485, -.074), (.050, .036, .016), k=.04, pts=(0,))
    # Arms far too long, wire over bone.
    B("ell", (.182, 1.550, .010), (.037, .043, .038), k=.045, pts=(0,)); B("ell", (.232, 1.450, -.008), (.0235, .060, .026), k=.04, pts=(0,)); B("ell", (.240, 1.455, .026), (.022, .066, .020), k=.04, pts=(0,)); B("ell", (.396, 1.100, .004), (.0225, .065, .026), k=.03, pts=(0,)); B("cone", (.186, 1.545, .010), (.360, 1.212, .015), .026, .0165, k=.03); B("cone", (.202, 1.475, -.010), (.325, 1.262, -.002), .0145, .010, k=.018); B("cone", (.215, 1.495, .026), (.345, 1.250, .030), .013, .010, k=.016); B("ell", (.363, 1.205, .026), (.0215, .029, .026), k=.016, pts=(0,)); B("ell", (.352, 1.20, .0), (.018, .02, .015), k=.016, pts=(0,))
    B("cone", (.363, 1.195, .018), (.500, .800, -.030), .0205, .0128, k=.018); B("cone", (.378, 1.165, .004), (.462, .92, -.022), .0145, .006, k=.014); B("cone", (.392, 1.150, .024), (.488, .86, -.010), .012, .006, k=.014); B("ell", (.508, .795, -.022), (.0135, .0155, .012), k=.01, pts=(0,)); B("cone", (.503, .790, -.032), (.530, .685, -.047), .0165, .0225, k=.014)
    for i, (dx, dz, l) in enumerate([(-.026, -.030, .94), (-.008, -.012, 1.10), (.011, .007, 1.06), (.026, .025, .88)]):  # fingers with two long joints, then claws like hooks
        a = (.531 + dx * .8, .682, -.047 + dz * .8); b = (.545 + dx * 1.4, .682 - .088 * l, -.066 + dz * 1.2); d = (.551 + dx * 1.6, .682 - .166 * l, -.092 + dz * 1.25); m = (.552 + dx * 1.65, .682 - .222 * l, -.116 + dz * 1.25); g = (.548 + dx * 1.6, .682 - .282 * l, -.160 + dz * 1.2)
        B("cone", (.508 + dx * .3, .77, -.034 + dz * .3), a, .006, .0088, k=.008); B("ell", a, (.0108, .0108, .0108), k=.006, pts=(0,)); B("cone", a, b, .0082, .0070, k=.004); B("ell", b, (.0102, .0102, .0102), k=.004, pts=(0,)); B("cone", b, d, .0068, .0066, k=.003); B("cone", d, m, .0078, .0056, k=.003); B("cone", m, g, .0056, .0010, k=.003)
    B("cone", (.508, .745, -.050), (.488, .680, -.108), .0110, .0082, k=.010); B("cone", (.488, .680, -.108), (.484, .628, -.136), .0078, .0066, k=.003); B("cone", (.484, .628, -.136), (.488, .565, -.176), .0066, .0010, k=.003)
    # Legs: no flesh to speak of, knees like fists, feet that have grown long.
    B("ell", (.096, .972, .012), (.046, .050, .050), k=.045, pts=(0,)); B("ell", (.108, .80, -.030), (.034, .115, .032), k=.04, pts=(0,)); B("ell", (.106, .78, .026), (.032, .110, .028), k=.04, pts=(0,)); B("ell", (.126, .40, .018), (.0235, .080, .028), k=.03, pts=(0,)); B("cone", (.097, .965, .010), (.124, .57, -.044), .044, .0225, k=.03); B("cone", (.106, .90, -.032), (.122, .62, -.066), .022, .012, k=.022); B("cone", (.100, .90, .040), (.120, .62, -.008), .020, .011, k=.02); B("ell", (.125, .552, -.058), (.026, .034, .027), k=.02, pts=(0,)); B("ell", (.140, .55, -.035), (.014, .022, .02), k=.014, pts=(0,)); B("ell", (.110, .55, -.035), (.014, .022, .02), k=.014, pts=(0,))
    B("cone", (.125, .535, -.046), (.130, .12, .052), .0225, .0125, k=.016); B("cone", (.124, .475, -.006), (.130, .27, .036), .0205, .008, k=.018); B("ell", (.146, .104, .054), (.011, .015, .013), k=.01, pts=(0,)); B("ell", (.115, .108, .052), (.010, .014, .012), k=.01, pts=(0,)); B("cone", (.130, .19, .058), (.131, .055, .084), .008, .015, k=.012)
    B("cone", (.131, .080, .050), (.137, .034, -.095), .0195, .0160, k=.016); B("cone", (.131, .030, .080), (.137, .020, -.08), .015, .013, k=.016)
    for dx, l in ((-.028, .96), (-.009, 1.1), (.010, 1.02), (.026, .86)): B("cone", (.137 + dx * .55, .032, -.075), (.139 + dx, .022, -.110 - .058 * l), .0088, .0076, k=.006); B("ell", (.139 + dx, .022, -.110 - .058 * l), (.0092, .009, .0092), k=.004, pts=(0,)); B("cone", (.139 + dx, .020, -.112 - .058 * l), (.140 + dx * 1.12, .006, -.114 - .112 * l), .0070, .0010, k=.003)
    # Neck: cords. Head: a bare skull with skin drawn over it, pits for eyes, slits for a nose, a mouth cut too wide.
    c((0, 1.565, .034), (0, 1.735, -.010), .040, .036, .035); B("cone", (.030, 1.665, .022), (.150, 1.575, .030), .012, .014, k=.045); B("cone", (.020, 1.572, -.040), (.044, 1.742, -.012), .0078, .0088, k=.012); c((0, 1.60, -.020), (0, 1.692, -.052), .013, .0115, .012); B("cone", (.052, 1.585, .045), (.026, 1.72, .020), .013, .012, k=.022)
    s.loft((0, 0, 0), (0, 1, 0), X, [(1.652, -.086, .012, .014, .014), (1.664, -.082, .026, .027, .027), (1.685, -.070, .046, .042, .036), (1.712, -.054, .060, .057, .0415), (1.742, -.044, .070, .064, .046), (1.772, -.032, .082, .074, .053), (1.803, -.016, .096, .086, .062), (1.840, -.004, .104, .096, .0700), (1.880, .002, .102, .092, .0715), (1.916, .004, .084, .074, .0600), (1.944, .004, .048, .043, .036), (1.958, .004, .012, .012, .010)], .02)
    B("cone", (.012, 1.842, -.0925), (.050, 1.838, -.0700), .0085, .0095, k=.030); B("cone", (.040, 1.774, -.0800), (.0560, 1.792, -.020), .0090, .0080, k=.030); B("cone", (.0440, 1.752, -.010), (.0350, 1.690, -.034), .0085, .0080, k=.030); B("cone", (.0330, 1.688, -.040), (.012, 1.667, -.092), .0070, .0080, k=.026)
    B("ell", (.052, 1.738, -.070), (.014, .024, .030), k=.030, sub=True, pts=(0,)); B("ell", (.071, 1.838, -.045), (.010, .026, .030), k=.026, sub=True, pts=(0,))
    B("ell", (.0305, 1.805, -.106), (.0205, .0205, .034), k=.020, sub=True, pts=(0,)); B("ell", (.0290, 1.8045, -.0740), (.0165, .0170, .0160), k=.0015, pts=(0,)); e((0, 1.790, -.0985), (.0065, .022, .0085), .014); B("ell", (.0052, 1.771, -.1135), (.0026, .0085, .009), k=.004, sub=True, pts=(0,))
    e((0, 1.7115, -.092), (.0385, .0082, .060), .006, True); B("cone", (.028, 1.713, -.080), (.050, 1.7215, -.050), .0050, .0012, k=.005, sub=True); B("ell", (.0715, 1.795, .006), (.0035, .014, .010), k=.010, pts=(0,)); B("ell", (.0700, 1.794, .000), (.0045, .007, .004), k=.004, sub=True, pts=(0,))
    for i in range(15):  # teeth: thin, uneven, too many
        a = (i - 7) * .185; x = np.sin(a) * .0300; z = -.074 - np.cos(a) * .0310; h = .011 + .005 * ((i * 7) % 5) / 4; c((x, 1.7245, z), (x * 1.02, 1.7235 - h, z - .002), .0029, .0006, .0012); x, z = np.sin(a) * .0265, -.074 - np.cos(a) * .0290; h = .008 + .005 * ((i * 5 + 2) % 7) / 6; c((x, 1.7000, z), (x * 1.02, 1.7010 + h, z - .001), .0027, .0006, .0012)
    v, f, n, _ = s.mesh((-.64, -.02, -.30), (.64, 1.98, .2), .0040 if len(sys.argv) < 3 else .008); n = norm(n); x, y, z = v.T; ax = np.abs(x); av = np.stack([ax, y, z], 1)
    g1 = grain(v, 21, 6, 20)[:, None]; g2 = grain(v, 22, 34, 90)[:, None]; C = np.tile(V(.560, .548, .520), (len(v), 1))
    def tint(w, col): nonlocal C; w = np.clip(np.asarray(w), 0, 1).reshape(-1, 1); C = C * (1 - w) + V(*col) * w
    def spot(p, r): return np.clip(1.4 - 1.4 * np.linalg.norm(av - V(*p), axis=1) / r, 0, 1)
    tint(ramp(-.2, -.9, n[:, 1]) * .25, (.40, .37, .35)); tint(ramp(.25, .9, n[:, 2]) * (y > 1.0) * (y < 1.7) * .35, (.40, .385, .375)); tint(ramp(.2, 1.2, g1[:, 0]) * .28, (.42, .40, .43)); tint(ramp(.8, 1.7, g2[:, 0]) * .30, (.44, .33, .30))
    for p, r in (((.363, 1.205, .02), .062), ((.125, .552, -.06), .062), ((.53, .685, -.05), .055), ((.14, .03, -.12), .07), ((.180, 1.575, .02), .045), ((.112, 1.05, -.03), .04)): tint(spot(p, r) * .55, (.42, .27, .245))
    tint(ramp(.72, .60, y) * (ax > .42) * .80, (.150, .108, .092)); tint(ramp(.52, .47, y) * (ax > .42), (.040, .033, .028)); tint(ramp(1.0, .72, y) * (ax > .40) * ramp(-.2, 1.0, g2[:, 0]) * .5, (.23, .10, .08)); tint(ramp(.16, .02, y) * .65, (.17, .135, .11)); tint(ramp(-.150, -.172, z) * (y < .05) * .9, (.045, .037, .03))
    head = y > 1.66; tint(np.clip(spot((.0300, 1.805, -.092), .046) * 1.7, 0, 1) * head * .92, (.105, .070, .072)); ball = np.linalg.norm((av - V(.0290, 1.8045, -.0740)) / V(.0165, .0170, .0160), axis=1) < 1.12; tint(ball * (z < -.074), (.012, .010, .010)); mouth = (np.abs(y - 1.7125 - ax * .03) < .0125 * np.sqrt(np.clip(1 - (ax / .046) ** 2, 0, 1)) + .0005) & (z < -.03) & (z > -.128) & (ax < .046) & (z > -.13); tint(mouth, (.075, .016, .014)); arc = np.abs(np.hypot(ax, (z + .073)) - .0300) < .0050; tint(mouth & arc & (z < -.074) & (np.abs(y - 1.712) < .0125), (.42, .36, .235)); tint(spot((0, 1.712, -.105), .046) * (1 - mouth) * .55, (.27, .105, .09))
    C = C * (1 + .07 * g1 + .06 * g2); eye = (ball & (z < -.074)).astype(np.float32)[:, None]
    bones = {"hips": (None, (0, 1.0, .02), (0, 1.06, .03), 1), "spine": ("hips", (0, 1.08, .04), (0, 1.26, .05), 1), "chest": ("spine", (0, 1.3, .03), (0, 1.55, .02), .7), "neck": ("chest", (0, 1.59, .02), (0, 1.69, -.03), .9), "head": ("neck", (0, 1.72, -.035), (0, 1.86, -.05), .62)}
    for m, q in ((1, "L"), (-1, "R")): bones.update({"arm" + q: ("chest", (m * .185, 1.56, .01), (m * .35, 1.23, .015), 1), "fore" + q: ("arm" + q, (m * .362, 1.2, .015), (m * .49, .83, -.028), 1), "hand" + q: ("fore" + q, (m * .503, .785, -.032), (m * .53, .69, -.05), 1), "claw" + q: ("hand" + q, (m * .53, .672, -.05), (m * .552, .45, -.12), .9), "thigh" + q: ("hips", (m * .1, .97, .01), (m * .123, .59, -.04), 1), "shin" + q: ("thigh" + q, (m * .125, .545, -.045), (m * .13, .15, .05), 1), "foot" + q: ("shin" + q, (m * .13, .1, .055), (m * .14, .02, -.16), 1)})
    # The jaw is told apart by the cut of the mouth, not by distance, so it can drop open.
    warp = v + (v - V(0, 1.77, -.05)) * (1.1 * ramp(1.63, 1.68, y))[:, None]; warp = np.where((ax > .42)[:, None] & (y < .8)[:, None], v + (v - V(0, .6, -.09)) * V(0, .15, .5), warp)
    keep("creature", v, f, n, np.concatenate([np.clip(C, 0, 1), 1 - eye], 1), None, warp); p = pathlib.Path("assets-raw/built/creature.json"); d = json.loads(p.read_text()); j, w, names = weights(v, bones); W = np.zeros((len(v), len(names) + 1), np.float32); np.put_along_axis(W, j, w, 1)
    low = ramp(1.724, 1.700, y + (z + .10) * .35) * ramp(-.012, -.042, z) * (y > 1.62) * ramp(1.645, 1.662, y + .0 * z) * ramp(.060, .050, ax); h = names.index("head"); W[:, -1] = low; W[:, :-1] *= (1 - low)[:, None]; names.append("jaw"); bones["jaw"] = ("head", (0, 1.735, -.020), (0, 1.67, -.11), 1); j = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, j, 1); w /= w.sum(1, keepdims=True); d.update(j=j.ravel().tolist(), w=np.round(w, 4).ravel().tolist(), bones=[dict(name=k, parent=bones[k][0], head=bones[k][1]) for k in names]); p.write_text(json.dumps(d))

HA = np.array([0, -.488, -.873]); HU = np.array([0, .873, -.488]); HO = np.array([0, 1.225, -.60])
def on_head(t, x, n): p = HO + HA * t + HU * n; return (x, float(p[1]), float(p[2]))
def deer_live():
    """A standing deer, .95 m at the shoulder, facing -z, every joint a little open."""
    s = Beast(); c, e, B = s.cone, s.ell, s.both; X = (0, 1, 0)
    # Trunk: outline read off along the spine. z, middle, up, down, half width.
    T = [(-.475, .70, .02, .03, .02), (-.45, .70, .065, .085, .055), (-.40, .705, .135, .15, .088), (-.33, .71, .195, .19, .108), (-.25, .72, .225, .222, .121), (-.15, .725, .222, .238, .132), (-.02, .725, .200, .226, .141), (.10, .73, .192, .192, .139), (.20, .74, .199, .158, .127), (.30, .765, .187, .152, .118), (.40, .785, .150, .145, .106), (.455, .78, .115, .125, .088), (.50, .765, .080, .085, .060), (.53, .75, .040, .045, .032), (.542, .745, .012, .012, .012)]
    s.loft((0, 0, 0), (0, 0, 1), X, T, .02); c((0, .932, -.25), (0, .925, .22), .02, .018, .06)
    # Neck and throat.
    s.loft((0, .76, -.33), (0, .829, -.559), (0, .559, .829), [(-.10, 0, .16, .14, .080), (0, 0, .195, .150, .080), (.13, .0, .138, .112, .065), (.27, .0, .078, .076, .050), (.40, 0, .051, .056, .0435), (.50, .0, .046, .050, .042), (.56, 0, .03, .03, .03)], .075)
    # Head: narrow muzzle, wide brow, deep cheek.
    H = [(-.005, .0, .012, .012, .012), (.02, .0, .038, .042, .038), (.06, .0, .050, .060, .050), (.10, .0, .049, .067, .0505), (.14, -.002, .041, .061, .043), (.18, -.006, .034, .049, .033), (.225, -.009, .030, .037, .0265), (.265, -.010, .030, .031, .0255), (.295, -.010, .030, .027, .0265), (.315, -.008, .024, .022, .022), (.327, -.006, .010, .010, .010)]
    s.loft(HO, HA, HU, H, .03)
    B("ell", on_head(.105, .030, -.030), (.022, .038, .045), k=.025, pts=(0,)); B("cone", on_head(.085, .036, .041), on_head(.125, .040, .034), .0115, .010, k=.018)
    B("ell", on_head(.106, .0555, .014), (.013, .0185, .0215), k=.014, sub=True, pts=(0,)); B("ell", on_head(.106, .0400, .0145), (.0165, .0165, .0165), k=.003, pts=(0,)); B("cone", on_head(.088, .0475, .032), on_head(.124, .046, .030), .0055, .0045, k=.008); B("cone", on_head(.09, .047, -.004), on_head(.122, .045, -.001), .004, .0035, k=.007)
    e(on_head(.312, 0, .004), (.0215, .017, .012), .010); B("ell", on_head(.322, .0135, .006), (.0055, .0065, .008), k=.005, sub=True, pts=(0,)); s.loft(on_head(.225, 0, -.036), HA, HU, [(0, 0, .010, .016, .015), (.04, 0, .010, .014, .0165), (.075, 0, .009, .010, .014), (.085, 0, .004, .004, .006)], .012)
    # Ears: long shells, open to the front and side.
    ed, en = V(.70, .66, .20), V(.42, -.10, -.90); E = [(-.02, 0, .012, .014, .012), (.012, 0, .013, .015, .017), (.05, 0, .009, .013, .031), (.09, 0, .007, .011, .036), (.13, 0, .006, .008, .029), (.16, 0, .005, .005, .014), (.176, 0, .003, .003, .004)]
    s.pair(on_head(.030, .034, .030), tuple(ed), tuple(en), E, .012); s.pair(tuple(V(*on_head(.030, .034, .030)) + en / np.linalg.norm(en) * .0085), tuple(ed), tuple(en), [(.022, 0, .006, .004, .006), (.05, 0, .010, .010, .022), (.09, 0, .010, .010, .028), (.13, 0, .009, .007, .021), (.158, 0, .006, .004, .008)], .005, True)
    # Front legs: blade, upper arm, elbow, forearm, knee, cannon, split hoof.
    s.pair((.066, .90, -.20), (.10, -.80, -.42), (0, .42, -.80), [(0, 0, .03, .03, .02), (.08, 0, .055, .06, .042), (.17, 0, .064, .075, .050), (.26, 0, .058, .085, .050), (.31, 0, .04, .06, .035)], .045)
    s.pair((.092, .63, -.335), (0, -.75, .55), (0, .55, .75), [(-.03, 0, .04, .04, .035), (.05, 0, .055, .055, .042), (.12, 0, .045, .045, .036), (.15, 0, .03, .03, .026)], .04)
    s.pair((.088, .585, -.272), (-.055, -1, 0), (0, 0, -1), [(0, 0, .046, .050, .036), (.06, 0, .040, .040, .032), (.13, 0, .029, .029, .0245), (.21, .0, .0205, .0225, .0185), (.27, .001, .0195, .021, .0185), (.295, .002, .0215, .022, .0205), (.32, .0, .0185, .021, .0185), (.35, -.001, .0145, .0175, .0145), (.42, -.001, .0135, .0165, .0132), (.475, -.001, .0145, .018, .0145), (.50, -.001, .0175, .0215, .0175), (.525, 0, .0145, .017, .0155)], .012)
    # Back legs: haunch, stifle, gaskin with its tendon, hock, long cannon.
    s.pair((.072, .895, .36), (.09, -1, -.26), (0, -.26, 1), [(0, 0, .05, .06, .03), (.08, .005, .105, .105, .052), (.18, .01, .115, .115, .062), (.28, .0, .095, .092, .058), (.36, -.012, .06, .055, .044), (.41, -.02, .035, .035, .03)], .045)
    s.pair((.098, .585, .235), (-.10, -.66, .74), (0, .74, .66), [(-.05, 0, .030, .025, .022), (-.01, 0, .070, .044, .038), (.03, .0, .086, .049, .043), (.09, 0, .076, .041, .036), (.15, .004, .058, .031, .0265), (.21, .008, .042, .023, .0195), (.245, .008, .034, .02, .0170), (.27, .008, .024, .02, .016)], .05)
    B("ell", (.074, .405, .466), (.0165, .030, .021), k=.014, pts=(0,))
    s.pair((.074, .405, .452), (-.02, -1, -.085), (0, -.085, 1), [(-.01, 0, .020, .022, .0175), (.03, .0, .020, .0215, .0175), (.07, -.001, .0175, .018, .0155), (.13, 0, .0155, .0155, .0135), (.23, 0, .0155, .0155, .0135), (.29, 0, .0165, .0165, .015), (.32, .002, .0205, .0185, .0178), (.345, 0, .017, .016, .0155)], .012)
    for z, x in ((-.272, .0595), (.424, .067)):  # pastern and hooves
        B("cone", (x, .078, z), (x, .048, z - .022), .0150, .0148, k=.008); B("ell", (x - .008, .056, z + .004), (.0055, .009, .0065), k=.005, pts=(0,)); B("ell", (x + .008, .056, z + .004), (.0055, .009, .0065), k=.005, pts=(0,))
        for d in (-.0095, .0105): B("cone", (x + d, .045, z - .020), (x + d, .017, z - .030), .0118, .0140, k=.004); B("cone", (x + d, .015, z - .032), (x + d * .75, .0085, z - .066), .0132, .0062, k=.005)
    s.loft((0, .872, .490), (0, -.90, .30), (0, .30, .90), [(-.05, -.030, .004, .008, .008), (-.02, -.018, .018, .02, .020), (.03, -.004, .022, .024, .030), (.10, 0, .022, .020, .036), (.17, 0, .018, .016, .034), (.22, 0, .012, .011, .022), (.25, 0, .004, .004, .006)], .02)
    s.cone((-.3, -.052, -.4), (.3, -.052, -.4), .05, .05, .001, True); s.cone((-.3, -.052, .4), (.3, -.052, .4), .05, .05, .001, True)
    v, f, n, _ = s.mesh((-.2, -.02, -.95), (.2, 1.42, .62), .0034 if len(sys.argv) < 3 else .006); n = norm(n); x, y, z = v.T; ax = np.abs(x); q = v - HO; t = q @ HA; h = q @ HU; head = ramp(-.30, -.36, z) * ramp(1.0, 1.06, y); g1 = grain(v, 2, 8, 26)[:, None]; g2 = grain(v, 4, 50, 130)[:, None]
    C = np.tile(V(.190, .118, .066), (len(v), 1)); fur = np.ones((len(v), 1), np.float32)
    def tint(w, col): nonlocal C; w = np.clip(np.asarray(w), 0, 1).reshape(-1, 1); C = C * (1 - w) + V(*col) * w
    trunk = ramp(.42, .5, y); neck = ramp(-.30, -.40, z) * ramp(.80, .95, y) * (1 - ramp(-.03, .02, t) * (h > -.09)); isear = ((ax > .040) & (y > 1.222) & (z > -.69)); tail = ramp(.505, .535, z) * (y > .62) * ramp(.865, .80, y)
    tint(ramp(.80, .95, y) * ramp(.10, .85, n[:, 1]) * (z > -.40) * .75, (.088, .054, .033)); tint(ramp(.045, .0, ax) * ramp(.86, .92, y) * (z > -.35) * .6, (.045, .029, .02)); tint(neck * ramp(.2, .9, n @ V(0, .56, .83)) * .6, (.085, .053, .033))
    tint((1 - trunk) * .75, (.215, .125, .062)); tint(ramp(.40, .15, y) * .35, (.13, .088, .056))
    tint(trunk * ramp(.6, .75, y) * (.30 + .25 * g1[:, 0]), (.170, .122, .083)); tint(trunk * ramp(.72, .56, y) * .35, (.255, .175, .108)); belly = ramp(-.15, -.75, n[:, 1]) * (y > .44) * (y < .68) * (z > -.30) * ramp(.52, .44, z); tint(belly * .95, (.60, .545, .46)); inner = ramp(.25, .75, -n[:, 0] * np.sign(x)) * (y > .16) * (y < .68) * (ax < .14); tint(inner * ramp(.10, .35, y) * .8, (.56, .49, .39)); tint(ramp(-.36, -.44, z) * ramp(.85, .74, y) * ramp(0, -.6, n[:, 2]) * .35, (.115, .075, .047))
    tint(ramp(.05, .12, y) * 0 + ramp(.13, .06, y) * .5, (.075, .05, .035)); tint(ramp(.42, .49, z) * ramp(.062, .025, ax) * ramp(.88, .79, y) * ramp(.60, .68, y) * .85, (.66, .61, .53))
    # Face: gray-brown, pale ring round the eye, white throat, white band behind a black nose.
    tint(head * ramp(-.02, .03, t) * .55, (.150, .100, .065)); tint(head * ramp(.10, .22, t) * ramp(.3, .8, n @ HU) * .55, (.075, .05, .036)); thr = np.linalg.norm((v - V(*on_head(.055, 0, -.085))) / V(.062, .075, .10), axis=1); tint(ramp(1.15, .75, thr) * ramp(.15, -.35, n @ HU), (.62, .57, .49)); tint(head * ramp(.04, .10, t) * ramp(-.25, -.7, n @ HU) * .85, (.60, .55, .47))
    for m in (1, -1): d = np.linalg.norm((v - V(*on_head(.106, m * .052, .014))) / 1.0, axis=1); tint(ramp(.034, .024, d) * .45, (.42, .35, .27)); tint(ramp(.0225, .0195, d), (.018, .012, .010))
    tint(ramp(.262, .275, t) * ramp(.312, .297, t) * head * .85, (.60, .56, .49)); tint(ramp(.24, .27, t) * ramp(-.012, -.03, h) * head * .9, (.62, .58, .51)); nose = ramp(.293, .302, t) * ramp(-.020, -.010, h) * head; tint(nose, (.012, .011, .012)); fur *= 1 - nose[:, None]
    inside = isear * ramp(.15, .6, n @ (en / np.linalg.norm(en))); ek = (np.stack([ax, y, z], 1) - V(*on_head(.030, .034, .030))) @ (ed / np.linalg.norm(ed)); nn = np.stack([np.abs(n[:, 0]) * np.sign(n[:, 0] * x), n[:, 1], n[:, 2]], 1) @ (en / np.linalg.norm(en)); inside = isear * ramp(.1, .55, nn); tint(isear * (1 - inside) * .5, (.10, .068, .045)); tint(inside * .9, (.50, .43, .36)); tint(inside * ramp(.09, .03, ek) * .55, (.30, .19, .15)); tint(isear * ramp(.135, .17, ek) * .8, (.035, .025, .02))
    tint(tail * ramp(-.05, -.35, n @ V(0, .30, .90)), (.80, .77, .71)); tint(tail * ramp(.030, .037, ax) * .7, (.70, .66, .58)); tint(tail * ramp(.2, .6, n @ V(0, .30, .90)) * ramp(.034, .02, ax) * .7, (.125, .072, .042))
    C = C * (1 + .10 * g1 + .07 * g2); hoof = ramp(.052, .044, y) * (y < .06); tint(hoof, (.022, .018, .016)); fur *= 1 - hoof[:, None]
    zone = lambda a, b, k: (lambda v: ramp(a, b, v[:, k]) + 1e-4)
    bones = {"hips": (None, (0, .82, .32), (0, .80, .46), .085, 1), "spine": ("hips", (0, .82, .10), (0, .79, .26), .10), "chest": ("spine", (0, .80, -.14), (0, .77, .04), .12), "fore": ("chest", (0, .82, -.24), (0, .74, -.34), .105)}
    N = lambda t, n=0: (0, .76 + .829 * t + .559 * n, -.33 - .559 * t + .829 * n)
    bones.update({"neck": ("fore", N(.04, .01), N(.17), .07), "neck2": ("neck", N(.21), N(.33), .055), "neck3": ("neck2", N(.37), N(.49), .045), "head": ("neck3", (0, 1.205, -.605), on_head(.27, 0, .01), .045), "jaw": ("head", on_head(.075, 0, -.035), on_head(.29, 0, -.036), .008, 1, lambda v: ((v - HO) @ HU < -.026) * ramp(.10, .19, (v - HO) @ HA)), "tail": ("hips", (0, .865, .505), (0, .80, .53), .02), "tailb": ("tail", (0, .775, .535), (0, .67, .57), .02)})
    for m, k in ((1, "L"), (-1, "R")):
        bones.update({"ear" + k: ("head", tuple(on_head(.030, m * .036, .032)), tuple(V(*on_head(.030, m * .034, .030)) + V(m * .70, .66, .20) * .15), .018, 1, lambda v, m=m: ramp(.036, .052, v[:, 0] * m) * ramp(1.215, 1.24, v[:, 1])),
            "blade" + k: ("fore", (m * .07, .88, -.21), (m * .088, .70, -.31), .028), "arm" + k: ("blade" + k, (m * .092, .655, -.345), (m * .090, .575, -.285), .03, 1, zone(.72, .62, 1)), "shin" + k: ("arm" + k, (m * .088, .545, -.262), (m * .075, .33, -.272), .02, 1, zone(.60, .53, 1)), "can" + k: ("shin" + k, (m * .072, .292, -.272), (m * .061, .12, -.271), .015, 1, zone(.36, .28, 1)), "toe" + k: ("can" + k, (m * .0605, .085, -.270), (m * .0595, .02, -.31), .016, 1, zone(.12, .08, 1)),
            "thigh" + k: ("hips", (m * .075, .80, .345), (m * .100, .62, .265), .06, 1, lambda v: zone(.86, .70, 1)(v) * zone(.13, .23, 2)(v)), "calf" + k: ("thigh" + k, (m * .100, .565, .235), (m * .078, .43, .425), .024, 1, zone(.68, .55, 1)), "shank" + k: ("calf" + k, (m * .074, .402, .455), (m * .067, .12, .428), .016, 1, zone(.45, .385, 1)), "hoof" + k: ("shank" + k, (m * .067, .085, .426), (m * .067, .02, .385), .016, 1, zone(.12, .08, 1))})
    w = 1 + 1.25 * ramp(-.44, -.60, z) * ramp(.95, 1.1, y) + 1.0 * ramp(.35, .12, y); pv = np.stack([np.zeros(len(v)), y, z], 1); warp = v.copy(); hm = (1.35 * ramp(-.10, .05, t) * head)[:, None]; warp = warp + (v - HO) * hm; low = ramp(.60, .2, y)[:, None]; cx = np.stack([np.sign(x) * .068, y, np.where(z < .1, -.272, .43)], 1); warp = warp + (v - cx) * V(1, 0, 1) * low * .9
    keep("deer_live", v, f, n, np.concatenate([np.clip(C, 0, 1), fur], 1), bones, warp)
    # Small antlers of a young buck: burr, a beam that sweeps out and curls forward, two points and the tip.
    s = Beast(); c = s.cone
    def beam(pts, r0, r1, k=.006):
        for i, (p, q) in enumerate(zip(pts, pts[1:])): m = len(pts) - 1; s.both("cone", tuple(p), tuple(q), r0 + (r1 - r0) * i / m, r0 + (r1 - r0) * (i + 1) / m, k=k)
    b = np.array(on_head(.052, .027, .046)); main = np.array([[0, -.012, 0], [.006, .02, .008], [.026, .058, .026], [.052, .096, .036], [.074, .134, .026], [.084, .168, -.002], [.084, .194, -.036], [.077, .209, -.070]]) + b; s.both("ell", tuple(b + V(.002, .014, .004)), (.0165, .0085, .0165), k=.004, pts=(0,)); beam(main, .0115, .0035); beam(np.array([[.012, .032, .014], [.010, .062, -.010], [.008, .092, -.018]]) + b, .0072, .0018); beam(np.array([[.065, .118, .031], [.069, .158, .034], [.064, .200, .026]]) + b, .0082, .0018); beam(np.array([[.084, .180, -.018], [.088, .213, -.016], [.083, .243, -.024]]) + b, .0062, .0016)
    v, f, n, _ = s.mesh((-.16, 1.18, -.80), (.16, 1.58, -.50), .0022); n = norm(n); up = (v[:, 1] - b[1])[:, None]; C = V(.16, .105, .06) * (1 - ramp(.02, .22, up)) + V(.40, .32, .22) * ramp(.02, .22, up); C = C * (1 + .22 * grain(v, 6, 60, 260)[:, None]); keep("deer_antler", v, f, n, np.concatenate([np.clip(C, 0, 1), np.zeros((len(v), 1))], 1))

JO, JA, JU = np.array([0, .252, -.168]), np.array([0, -.34, -.94]), np.array([0, .94, -.34])
def on_hare(t, x, n): p = JO + JA * t + JU * n; return (x, float(p[1]), float(p[2]))
def hare():
    """A lean, long-eared hare in a half crouch, facing -z."""
    s = Beast(); c, e, B = s.cone, s.ell, s.both
    T = [(-.165, .145, .008, .01, .008), (-.15, .145, .028, .032, .022), (-.115, .145, .050, .055, .038), (-.07, .147, .062, .062, .045), (-.01, .150, .070, .066, .051), (.05, .152, .076, .066, .056), (.10, .150, .074, .064, .058), (.145, .143, .058, .060, .050), (.18, .135, .034, .042, .032), (.20, .130, .008, .012, .010)]
    s.loft((0, 0, 0), (0, 0, 1), (0, 1, 0), T, .012); s.loft((0, .150, -.105), (0, .80, -.60), (0, .60, .80), [(-.03, 0, .04, .045, .034), (.02, 0, .038, .042, .032), (.06, 0, .031, .034, .028), (.10, 0, .024, .026, .024), (.125, 0, .012, .012, .012)], .022)
    s.loft(JO, JA, JU, [(-.012, 0, .006, .006, .006), (.004, 0, .021, .022, .018), (.028, 0, .0262, .031, .0240), (.052, -.001, .0250, .032, .0232), (.074, -.003, .0218, .0285, .0195), (.092, -.005, .0188, .0225, .0172), (.104, -.006, .0142, .0165, .0135), (.111, -.006, .006, .007, .006)], .012)
    B("ell", on_hare(.046, .0245, .007), (.007, .0095, .0105), k=.006, sub=True, pts=(0,)); B("ell", on_hare(.046, .0160, .007), (.0092, .0092, .0092), k=.0015, pts=(0,)); B("cone", on_hare(.034, .0205, .0170), on_hare(.054, .0190, .0175), .0026, .0022, k=.008); B("ell", on_hare(.040, .013, -.013), (.012, .015, .018), k=.012, pts=(0,)); B("ell", on_hare(.098, .0072, -.010), (.0082, .0090, .0095), k=.005, pts=(0,)); e(on_hare(.106, 0, .001), (.0052, .0045, .0045), .003)
    ed, en = V(.26, .90, .34), V(.72, .12, -.68); E = [(-.012, 0, .006, .007, .007), (.01, 0, .0075, .0085, .0095), (.04, 0, .0055, .0065, .0155), (.075, 0, .0042, .0052, .0195), (.11, 0, .0036, .0044, .0165), (.135, 0, .0030, .0034, .0095), (.148, 0, .002, .002, .003)]; eb = V(*on_hare(.006, .011, .017))
    s.pair(tuple(eb), tuple(ed), tuple(en), E, .006); s.pair(tuple(eb + en / np.linalg.norm(en) * .0050), tuple(ed), tuple(en), [(.012, 0, .004, .003, .004), (.04, 0, .006, .0050, .0110), (.075, 0, .006, .0050, .0145), (.11, 0, .005, .0042, .0118), (.132, 0, .004, .0026, .005)], .002, True)
    s.pair((.028, .185, -.095), (.12, -.86, -.30), (0, -.30, .86), [(0, 0, .015, .015, .010), (.03, 0, .024, .024, .017), (.06, 0, .021, .021, .015), (.075, 0, .012, .012, .010)], .018)
    B("cone", (.034, .135, -.112), (.035, .105, -.080), .016, .013, k=.015); s.pair((.035, .108, -.080), (-.09, -.97, -.16), (0, .16, -.97), [(0, 0, .0165, .0165, .0140), (.025, 0, .0130, .0130, .0110), (.055, 0, .0096, .0096, .0086), (.07, 0, .0090, .0090, .0085), (.088, 0, .0088, .0084, .0086)], .012); B("cone", (.028, .017, -.096), (.027, .0095, -.122), .0092, .0082, k=.006)
    for d in (-.0052, .0052): B("cone", (.027 + d, .009, -.118), (.027 + d, .007, -.130), .0055, .0045, k=.003)
    s.pair((.040, .178, .105), (.12, -.72, -.60), (0, -.60, .72), [(0, 0, .038, .040, .020), (.04, 0, .058, .056, .034), (.08, 0, .050, .050, .032), (.115, 0, .028, .028, .022)], .022); s.pair((.056, .108, .040), (-.09, -.60, .78), (0, .78, .60), [(-.022, 0, .010, .010, .008), (.0, 0, .026, .021, .018), (.02, 0, .0300, .0225, .0190), (.06, 0, .0245, .0175, .0155), (.10, .001, .0150, .0125, .0108), (.14, .001, .0105, .0105, .0092)], .022)
    s.pair((.0435, .0190, .152), (0, -.06, -1), (0, 1, 0), [(-.012, 0, .008, .009, .007), (0, .001, .0125, .0125, .0100), (.03, 0, .0105, .0110, .0092), (.07, -.001, .0100, .0088, .0105), (.105, -.002, .0095, .0068, .0125), (.125, -.003, .0070, .0055, .0110)], .007)
    for d in (-.0075, 0, .0075): B("cone", (.0435 + d, .009, .042), (.0435 + d * 1.15, .0068, .020 - (.005 if d == 0 else 0)), .0058, .0048, k=.003)
    s.loft((0, .155, .185), (0, .52, .85), (0, .85, -.52), [(-.02, 0, .012, .012, .012), (.012, 0, .015, .015, .014), (.035, 0, .015, .014, .015), (.055, 0, .008, .008, .009), (.063, 0, .002, .002, .003)], .008)
    v, f, n, _ = s.mesh((-.09, -.004, -.31), (.09, .435, .26), .0016 if len(sys.argv) < 3 else .0026); n = norm(n); x, y, z = v.T; ax = np.abs(x); q = v - JO; t = q @ JA; h = q @ JU; g1 = grain(v, 12, 30, 90)[:, None]; g2 = grain(v, 14, 160, 420)[:, None]; C = np.tile(V(.215, .150, .092), (len(v), 1)); fur = np.ones((len(v), 1), np.float32)
    def tint(w, col): nonlocal C; w = np.clip(np.asarray(w), 0, 1).reshape(-1, 1); C = C * (1 - w) + V(*col) * w
    nn = np.stack([n[:, 0] * np.sign(x), n[:, 1], n[:, 2]], 1); av = np.stack([ax, y, z], 1); ek = (av - eb) @ (ed / np.linalg.norm(ed)); isear = ramp(.018, .03, ek) * (h > .017); head = ramp(-.012, .03, t) * ramp(.185, .215, y) * (1 - isear)
    tint(ramp(.15, .215, y) * ramp(.05, .8, n[:, 1]) * .7 * (1 - isear), (.105, .075, .050)); tint(ramp(.10, .04, y) * .5, (.25, .165, .095)); tint(ramp(-.15, -.7, n[:, 1]) * (y > .05) * ramp(-.165, -.12, z) * ramp(.17, .13, y) * ramp(.050, .034, ax) * .95, (.62, .56, .47)); tint(ramp(.45, .85, -nn[:, 0]) * ramp(.13, .11, y) * ramp(.052, .042, ax) * .7, (.56, .48, .38)); tint(ramp(-.12, -.155, z) * ramp(.20, .165, y) * .35, (.24, .16, .095)); tint(ramp(.16, .19, z) * (y < .15) * .5, (.50, .44, .36))
    tint(head * ramp(-.012, -.024, h) * .85, (.58, .52, .44)); tint(head * ramp(.06, .10, t) * ramp(.004, .012, h) * .45, (.10, .072, .05)); tint(head * ramp(.075, .095, t) * ramp(.002, -.006, h) * .5, (.42, .35, .27))
    d = np.linalg.norm(av - V(*on_hare(.046, .0235, .007)), axis=1); tint(ramp(.0190, .0130, d) * .5, (.46, .37, .26)); tint(ramp(.0118, .0100, d), (.05, .028, .010)); nz = np.linalg.norm(v - V(*on_hare(.109, 0, .000)), axis=1); tint(ramp(.0075, .0050, nz), (.10, .055, .045))
    inside = isear * ramp(.1, .5, nn @ (en / np.linalg.norm(en))); tint(isear * (1 - inside) * .6, (.16, .115, .078)); tint(inside * .85, (.42, .32, .25)); tint(inside * ramp(.08, .02, ek) * .4, (.34, .20, .16)); tint(isear * ramp(.108, .132, ek), (.014, .012, .011))
    tl = ramp(.19, .205, z) * (y > .14); tint(tl, (.72, .68, .61)); tint(tl * ramp(.1, .6, n @ V(0, .85, -.52)), (.03, .024, .02)); C = C * (1 + .12 * g1 + .12 * g2)
    zone = lambda a, b, k: (lambda v: ramp(a, b, v[:, k]) + 1e-4); K = .235
    bones = {"hips": (None, (0, .165, .095), (0, .145, .155), .040, K), "spine": ("hips", (0, .170, .035), (0, .158, .080), .045), "chest": ("spine", (0, .168, -.030), (0, .152, .015), .045), "fore": ("chest", (0, .165, -.080), (0, .150, -.120), .036), "neck": ("fore", (0, .170, -.118), (0, .188, -.132), .024), "neck2": ("neck", (0, .200, -.140), (0, .215, -.152), .022), "neck3": ("neck2", (0, .222, -.156), (0, .234, -.165), .020), "head": ("neck3", (0, .242, -.172), on_hare(.095, 0, 0), .017), "jaw": ("head", on_hare(.030, 0, -.018), on_hare(.100, 0, -.018), .004, K, lambda v: ((v - JO) @ JU < -.013) * ramp(.045, .075, (v - JO) @ JA)), "tail": ("hips", (0, .155, .190), (0, .165, .205), .011), "tailb": ("tail", (0, .172, .217), (0, .180, .235), .010)}
    for m, k in ((1, "L"), (-1, "R")):
        M = lambda p, m=m: (m * p[0], p[1], p[2]); ed1 = ed / np.linalg.norm(ed); far = lambda v, m=m: ramp(.004, .02, (np.stack([v[:, 0] * m, v[:, 1], v[:, 2]], 1) - eb) @ ed1) * ((v - JO) @ JU > .010)
        bones.update({"ear" + k: ("head", M(tuple(float(q) for q in eb)), M(tuple(float(q) for q in eb + ed1 * .135)), .010, K, far), "blade" + k: ("fore", M((.028, .182, -.095)), M((.033, .145, -.108)), .012), "arm" + k: ("blade" + k, M((.034, .137, -.113)), M((.035, .112, -.086)), .010, K, zone(.155, .130, 1)), "shin" + k: ("arm" + k, M((.035, .105, -.080)), M((.030, .055, -.088)), .008, K, zone(.125, .102, 1)), "can" + k: ("shin" + k, M((.0290, .042, -.091)), M((.0282, .026, -.094)), .007, K, zone(.055, .040, 1)), "toe" + k: ("can" + k, M((.0280, .018, -.096)), M((.027, .008, -.126)), .007, K, zone(.028, .017, 1)),
            "thigh" + k: ("hips", M((.040, .165, .100)), M((.055, .125, .055)), .026, K, lambda v: zone(.195, .150, 1)(v) * zone(-.005, .035, 2)(v)), "calf" + k: ("thigh" + k, M((.056, .106, .038)), M((.046, .040, .130)), .011, K, zone(.135, .105, 1)), "shank" + k: ("calf" + k, M((.0435, .0200, .152)), M((.0435, .012, .060)), .009, K, zone(.046, .026, 1)), "hoof" + k: ("shank" + k, M((.0435, .0100, .045)), M((.0435, .007, .018)), .008, K, lambda v: zone(.046, .026, 1)(v) * zone(.060, .040, 2)(v))})
    warp = v + (v - JO) * (.9 * head + .35 * isear)[:, None]
    keep("hare", v, f, n, np.concatenate([np.clip(C, 0, 1), fur], 1), bones, warp)
{"deer": deer, "creature": rake, "player": player, "hand": hand, "deer_live": deer_live, "hare": hare}[sys.argv[1]]()
