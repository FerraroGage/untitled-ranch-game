"""Original characters, sculpted as signed-distance shapes, meshed, painted and weighted to bones."""
import numpy as np, json, pathlib, sys
from skimage.measure import marching_cubes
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
        v, f, nn, _ = marching_cubes(D, 0, spacing=(step,) * 3); return v + lo, f[:, ::-1], -nn if False else nn, D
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

def rake():
    s = Sculpt(); c, e, B = s.cone, s.ell, s.both
    # Pelvis and starved torso. It faces -z.
    e((0, 1.0, .01), (.115, .085, .085), .04); B("cone", (.045, .98, .02), (.115, 1.05, -.03), .03, .022, k=.025)
    c((0, 1.02, .03), (0, 1.22, .055), .062, .058, .05); c((0, 1.22, .055), (0, 1.48, .045), .08, .1, .06); e((0, 1.40, .0), (.128, .185, .105), .05); e((0, 1.17, -.075), (.1, .1, .06), .05, True)
    for i in range(8):  # ribs
        y, w = 1.56 - i * .042, [.085, .108, .122, .13, .132, .127, .115, .096][i]; pts = [(np.sin(a) * w, y - .055 * (1 - np.cos(a)) , .05 - np.cos(a + np.pi) * -.0 + (.055 if False else 0) - (1 - np.cos(a)) * .083) for a in np.linspace(.25, 2.75, 9)]
        for p, q in zip(pts, pts[1:]): B("cone", tuple(p), tuple(q), .0115, .0115, k=.011)
    for i in range(15): t = i / 14; e((0, 1.0 + t * .66, .098 + .02 * np.sin(t * 3) - max(0, t - .75) * .16), (.014, .012, .02), .014)
    c((0, 1.54, -.075), (0, 1.36, -.108), .016, .012, .02)  # sternum
    B("cone", (.015, 1.565, -.06), (.17, 1.585, .0), .013, .017, k=.018); B("ell", (.085, 1.47, .095), (.055, .085, .018), k=.02, pts=(0,))
    # Long arms, held out from the body.
    B("ell", (.185, 1.565, .01), (.048, .048, .048), k=.04, pts=(0,)); B("cone", (.185, 1.56, .01), (.36, 1.21, .015), .036, .024, k=.03); B("ell", (.24, 1.45, .005), (.03, .06, .034), k=.03, pts=(0,)); B("ell", (.362, 1.205, .02), (.031, .034, .034), k=.02, pts=(0,))
    B("cone", (.362, 1.2, .015), (.5, .80, -.03), .029, .0175, k=.02); B("ell", (.395, 1.1, .005), (.026, .06, .028), k=.02, pts=(0,)); B("ell", (.503, .785, -.032), (.023, .025, .017), k=.012, pts=(0,)); B("cone", (.503, .785, -.032), (.528, .69, -.045), .022, .029, k=.015)
    for i, (dx, dz, l) in enumerate([(-.028, -.028, .95), (-.008, -.012, 1.08), (.012, .006, 1.05), (.028, .022, .9)]):  # fingers and claws
        a = (.53 + dx * .75, .672, -.047 + dz); b = (.543 + dx * 1.3, .672 - .068 * l, -.062 + dz * 1.2); d = (.55 + dx * 1.45, .672 - .128 * l, -.083 + dz * 1.25); g = (.553 + dx * 1.45, .672 - .205 * l, -.118 + dz * 1.25)
        B("cone", a, b, .0108, .0092, k=.007); B("ell", b, (.0115, .0115, .0115), k=.005, pts=(0,)); B("cone", b, d, .0088, .0078, k=.005); B("cone", d, g, .0082, .0015, k=.004)
    B("cone", (.505, .735, -.055), (.485, .672, -.105), .0125, .0095, k=.012); B("cone", (.485, .672, -.105), (.482, .605, -.135), .009, .0015, k=.004)
    # Legs: thin thighs, big knees, long feet.
    B("ell", (.1, .985, .01), (.05, .05, .05), k=.04, pts=(0,)); B("cone", (.1, .97, .01), (.125, .56, -.045), .056, .031, k=.03); B("ell", (.125, .545, -.05), (.036, .042, .038), k=.02, pts=(0,)); B("cone", (.125, .53, -.04), (.13, .12, .055), .031, .018, k=.02); B("ell", (.127, .41, .008), (.03, .085, .034), k=.02, pts=(0,)); B("ell", (.13, .1, .058), (.024, .026, .03), k=.012, pts=(0,))
    B("cone", (.13, .08, .05), (.138, .035, -.105), .025, .021, k=.02)
    for dx, l in ((-.026, 1), (0, 1.1), (.025, .92)): B("cone", (.138 + dx * .7, .03, -.1), (.14 + dx, .02, -.1 - .062 * l), .012, .0095, k=.008); B("cone", (.14 + dx, .02, -.1 - .062 * l), (.142 + dx * 1.1, .008, -.1 - .105 * l), .0088, .0015, k=.004)
    # Neck and skull. The jaw hangs slightly open.
    c((0, 1.56, .035), (0, 1.70, -.035), .042, .036, .035); B("cone", (.03, 1.58, -.03), (.022, 1.715, -.04), .010, .010, k=.01); c((0, 1.6, -.045), (0, 1.68, -.07), .014, .012, .012)
    e((0, 1.822, -.03), (.077, .098, .1), .02); e((0, 1.765, -.082), (.058, .062, .052), .03); B("cone", (.062, 1.79, -.09), (.066, 1.77, -.02), .014, .014, k=.014); B("cone", (.012, 1.838, -.122), (.062, 1.84, -.098), .013, .011, k=.012); c((0, 1.7, -.06), (0, 1.682, -.115), .038, .026, .016)
    B("ell", (.031, 1.806, -.128), (.0225, .02, .03), k=.012, sub=True, pts=(0,)); B("ell", (.0085, 1.768, -.137), (.0055, .013, .013), k=.005, sub=True, pts=(0,)); e((0, 1.722, -.12), (.034, .017, .055), .008, True); B("ell", (.058, 1.752, -.105), (.016, .03, .03), k=.016, sub=True, pts=(0,)); B("ell", (.081, 1.8, -.012), (.007, .021, .014), k=.008, pts=(0,))
    for i in range(9):
        x = (i - 4) * .0066; z = -.139 + abs(i - 4) ** 2 * .0016; c((x, 1.7385, z), (x, 1.7235, z - .002), .0031, .0008, .0015); c((x * .92, 1.7035, z + .012), (x * .92, 1.7165, z + .009), .003, .0008, .0015)
    v, f, n, _ = s.mesh((-.64, -.02, -.27), (.64, 1.96, .2), .0052 if len(sys.argv) < 3 else .009)
    lum = np.full((len(v), 1), 1.0, np.float32); skin = V(.70, .665, .615); C = np.repeat(skin[None], len(v), 0)
    def tint(w, col): nonlocal C; C = C * (1 - w) + V(*col) * w
    for x in (.362, -.362): tint(near(v, (x, 1.2, .02), .09) * .45, (.52, .36, .32))
    for x in (.125, -.125): tint(near(v, (x, .545, -.05), .11) * .5, (.5, .35, .31))
    for m in (1, -1): tint(np.clip((.72 - v[:, 1]) / .14, 0, 1)[:, None] * (v[:, 0:1] * m > .4) * .9, (.17, .125, .11)); tint(np.clip(near(v, (m * .031, 1.806, -.118), .036) * 2.4, 0, 1), (.09, .055, .05))
    tint(np.clip((.12 - v[:, 1]) / .12, 0, 1)[:, None] * .75, (.2, .15, .12)); tint(np.clip(near(v, (0, 1.722, -.11), .05) * 1.6, 0, 1) * .85, (.16, .06, .05)); tint(((np.abs(v[:, 0]) < .034) & (v[:, 2] < -.128) & (v[:, 1] > 1.7025) & (v[:, 1] < 1.739))[:, None] * .8, (.62, .55, .4))
    r = np.random.default_rng(3); ph = r.uniform(0, 6, (6, 3)); fr = r.uniform(5, 22, (6, 3)); mott = sum(np.sin(v @ np.diag(fr[i]) @ np.ones(3) + ph[i, 0]) for i in range(6)) / 6; C = C * (1 + .16 * mott[:, None]); tint(np.clip(mott - .25, 0, 1)[:, None] * .5, (.45, .42, .46))
    bones = {"hips": (None, (0, 1.0, .02), (0, 1.06, .03), 1), "spine": ("hips", (0, 1.08, .04), (0, 1.26, .05), 1), "chest": ("spine", (0, 1.3, .03), (0, 1.55, .02), .7), "neck": ("chest", (0, 1.59, .02), (0, 1.69, -.03), .9), "head": ("neck", (0, 1.72, -.035), (0, 1.86, -.05), .62)}
    for m, q in ((1, "L"), (-1, "R")): bones.update({"arm" + q: ("chest", (m * .185, 1.56, .01), (m * .35, 1.23, .015), 1), "fore" + q: ("arm" + q, (m * .362, 1.2, .015), (m * .49, .83, -.028), 1), "hand" + q: ("fore" + q, (m * .503, .785, -.032), (m * .53, .69, -.05), 1), "claw" + q: ("hand" + q, (m * .53, .672, -.05), (m * .555, .5, -.1), .9), "thigh" + q: ("hips", (m * .1, .97, .01), (m * .123, .59, -.04), 1), "shin" + q: ("thigh" + q, (m * .125, .545, -.045), (m * .13, .15, .05), 1), "foot" + q: ("shin" + q, (m * .13, .1, .055), (m * .14, .02, -.16), 1)})
    save("creature", v, f, norm(n), np.concatenate([C, lum], 1), bones)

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
{"creature": rake, "player": player, "hand": hand}[sys.argv[1]]()
