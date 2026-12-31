"""The person under the hood: every garment is its own shape, so a cuff has an edge and nothing melts into the next thing. Faces -z, right hand on +x, arms held a little out."""
import numpy as np, json, pathlib
from sculpt import Beast, V, norm, ramp
from nets import marching_cubes
A = np.array
# Joints of the right side. The left is the mirror image.
SH, EL, WR = A([.192, 1.436, .012]), A([.356, 1.202, .014]), A([.478, .982, -.036]); HIP, KN, AN = A([.093, .905, .0]), A([.106, .502, -.008]), A([.110, .095, .022])
JOINTS = {"hips": (None, (0, .93, .005)), "spine": ("hips", (0, 1.05, .012)), "chest": ("spine", (0, 1.22, .016)), "neck": ("chest", (0, 1.492, .022)), "head": ("neck", (0, 1.565, .012)), "pack": ("chest", (0, 1.40, .15))}
def unit(v): v = A(v, float); return v / np.linalg.norm(v)
class Cloth(Beast):
    """Adds folds: a function that pushes the surface in and out."""
    def __init__(s, fold=None): super().__init__(); s.fold = fold
    def bag(s, c, r, k=.02, sub=False, soft=.35):
        """A box with round edges."""
        s.ops.append(("b", V(*c), V(*r), soft, 0, k, sub)); return s
    def can(s, a, b, ra, rb=None, k=.004, sub=False, edge=.002):
        """A round tin: straight sides and flat ends."""
        s.ops.append(("y", V(*a), V(*b), ra - edge, (ra if rb is None else rb) - edge, k, sub, edge)); return s
    def field(s, P, op):
        if op[0] == "y": ab = op[2] - op[1]; l = float(np.linalg.norm(ab)); u = ab / l; t = (P - op[1]) @ u; r = np.linalg.norm(P - op[1] - t[..., None] * u, axis=-1) - (op[3] + (op[4] - op[3]) * np.clip(t / l, 0, 1)); h = np.maximum(op[7] - t, t - l + op[7]); return np.hypot(np.maximum(r, 0), np.maximum(h, 0)) + np.minimum(np.maximum(r, h), 0) - op[7]
        if op[0] != "b": return super().field(P, op)
        r = op[2]; e = r.min() * op[3]; q = np.abs(P - op[1]) - (r - e); return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - e
    def box(s, op):
        t, a, b, ra, rb = op[:5]
        if t in "cy": m = max(ra, rb); return np.minimum(a, b) - m, np.maximum(a, b) + m
        if t in "bl": return a - b, a + b
        return a - b.max(), a + b.max()
    def mix(s, c, d, k, sub):
        w = np.clip(.5 - .5 * (c + d) / k, 0, 1) if sub else np.clip(.5 + .5 * (c - d) / k, 0, 1); return c + (-d - c) * w + k * w * (1 - w) if sub else c + (d - c) * w - k * w * (1 - w)
    def at(s, P, folds=True):
        """Distance at loose points."""
        P = np.asarray(P, np.float32); D = np.full(len(P), .3, np.float32)
        for op in s.ops: D = s.mix(D, s.field(P, op), op[5], op[6])
        return D - s.fold(P) if folds and s.fold else D
    def skin(s, lo, hi, step):
        lo, hi = V(*lo), V(*hi); n = np.ceil((hi - lo) / step).astype(int) + 1; ax = [lo[i] + np.arange(n[i]) * step for i in range(3)]; D = np.full(n, .25, np.float32)
        for op in s.ops:
            m = op[5] * 2 + .03; l, h = s.box(op); i0 = np.clip(np.floor((l - m - lo) / step).astype(int), 0, n); i1 = np.clip(np.ceil((h + m - lo) / step).astype(int) + 1, 0, n)
            if (i1 <= i0).any(): continue
            sl = tuple(slice(p, q) for p, q in zip(i0, i1)); P = np.stack(np.meshgrid(*[ax[i][sl[i]] for i in range(3)], indexing="ij"), -1); D[sl] = s.mix(D[sl], s.field(P, op), op[5], op[6])
        if s.fold: I = np.argwhere(np.abs(D) < .03); D[tuple(I.T)] -= s.fold(lo + I.astype(np.float32) * step)
        v, f, _, _ = marching_cubes(D, 0, spacing=(step,) * 3); v = v + lo; f = f.astype(np.int64)
        for _ in range(2):  # takes the stairs out of the grid
            S = np.zeros_like(v); N = np.zeros(len(v)); e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); np.add.at(S, e[:, 0], v[e[:, 1]]); np.add.at(N, e[:, 0], 1); v = v * .55 + S / np.maximum(N, 1)[:, None] * .45
        g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); q = np.einsum('ij,ij->i', v[f[:, 0]], g).sum(); f = f if q > 0 else f[:, ::-1]; return v.astype(np.float32), f
def normals(v, f):
    N = np.zeros(v.shape); g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for i in range(3): np.add.at(N, f[:, i], g)
    return norm(N)
def limb(P, a, b, c):
    """Where a point is along a bent limb, in meters from its start, and how it lies around it: front and outside."""
    side = np.sign(P[:, 0]); side[side == 0] = 1; q = P * np.stack([side, np.ones(len(P)), np.ones(len(P))], 1); ab, bc = b - a, c - b; la, lb = np.linalg.norm(ab), np.linalg.norm(bc); s = (q - a) @ ab / la; t = (q - b) @ bc / lb; up = np.linalg.norm(q - a - np.clip(s, 0, la)[:, None] * ab / la, axis=1) < np.linalg.norm(q - b - np.clip(t, 0, lb)[:, None] * bc / lb, axis=1)
    ax = np.where(up[:, None], a + s[:, None] * ab / la, b + t[:, None] * bc / lb); d = q - ax; r = np.linalg.norm(d, axis=1) + 1e-6; return np.where(up, s, la + t), -d[:, 2] / r, d[:, 0] / r, side, r
hump = lambda x, m, w: np.exp(-((x - m) / w) ** 2)
crease = lambda x: np.abs(np.sin(x)) - .62  # round on top, sharp in the valley
LU, LF = np.linalg.norm(EL - SH), np.linalg.norm(WR - EL); TH, SN = np.linalg.norm(KN - HIP), np.linalg.norm(AN - KN)

def coat_fold(P):
    x, y, z = P.T; ax = np.abs(x); s, fr, out, side, r = limb(P, SH, EL, WR); arm = ramp(.171, .231, ax + (1.36 - y) * .18) * (y < 1.52); k = side * 1.7; ang = np.arctan2(fr, out)
    # Sleeves: rings that pinch in the crook of the elbow, long slack twists above it, and cloth stacked over the cuff.
    F = arm * (.0062 * hump(s, LU, .062) * (.45 + .55 * fr) * crease(s * 98 + ang * 1.1 + k) + .0036 * hump(s, .15, .085) * crease(s * 36 - ang * 1.5 + k * 2) + .0042 * hump(s, LU + LF * .66, .05) * ramp(LU + LF * .86, LU + LF * .78, s) * crease(s * 88 + ang * .7 + k) + .003 * hump(s, .06, .05) * crease(ang * 2.4 + s * 30))
    body = 1 - arm; f = z < .012
    # Trunk: pulled in by the belt, so it bunches above and flares below. Tension runs from the armpits to the zip.
    F += body * (.0046 * hump(y, 1.075, .055) * crease(y * 74 + 1.7 * np.sin(x * 11 + 1) + z * 6) + .0052 * ramp(.98, .86, y) * crease(np.arctan2(x, -z) * 5.5 + 1.2 * np.sin(y * 13) + .4) + .004 * f * hump(y, 1.30, .085) * ramp(.03, .11, ax) * crease((y - ax * .9) * 46 + k) + .004 * (~f) * hump(y, 1.25, .1) * crease((y + ax * .7) * 34 + k))
    # Zip cover, yoke seam, four pockets with flaps, a drawn hem.
    F += body * f * (.0062 * ramp(.027, .022, np.abs(x + .008)) * (y < 1.475) * (y > .75) - .003 * ramp(.004, .0015, np.abs(np.abs(x + .008) - .019)) * (y < 1.47))
    F += (y > 1.44) * body * (.0045 * hump(y, 1.545, .035) * crease(y * 95 + 1.6 * np.cos(np.arctan2(x, z) * 2)) + .0034 * hump(y, 1.60, .07) * (z > .02) * crease(np.arctan2(x, z) * 4.2 + y * 22) - .0034 * np.exp(-((ax - .034 - .012 * (1.8 - y)) / .003) ** 2) * (y > 1.56) * (z > -.07))
    seam = lambda d, w=.0032: -.0034 * np.exp(-(d / w) ** 2); yoke = 1.385 - ax * .12 + (0 if f is None else 0); F += body * (ax < .19) * np.where(f, seam(y - yoke), seam(y - 1.39 + ax * .1)) * (np.abs(x + .008) > .024)
    F += arm * seam(s - .012, .004) * .9 + body * (y < 1.28) * seam(z - .012) * (ax > .12)
    def pocket(cx, y0, y1, w, up, flap): d = np.maximum(np.abs(ax - cx) - w, np.maximum(y0 - y, y - y1)); t = np.maximum(np.abs(ax - cx) - w - .003, np.maximum(y1 - flap - .008 * (1 - np.abs(ax - cx) / w) - y, y - y1 - .004)); return up * ramp(.004, -.007, d) + .0045 * ramp(.002, -.002, t)
    F += body * f * (pocket(.092, 1.215, 1.325, .042, .0065, .038) + pocket(.112, .815, .955, .056, .0105, .05)); F += body * .0042 * ramp(.784, .776, y); return F.astype(np.float32)
def coat():
    s = Cloth(coat_fold); c, e, B = s.cone, s.ell, s.both
    T = [(.745, .004, .156, .150, .204), (.79, .004, .158, .151, .207), (.87, .004, .156, .148, .204), (.94, .006, .144, .136, .190), (1.00, .008, .130, .124, .173), (1.05, .010, .126, .122, .168), (1.12, .012, .132, .130, .174), (1.20, .015, .138, .140, .183), (1.29, .018, .140, .145, .196), (1.36, .020, .137, .140, .197), (1.42, .022, .124, .120, .182), (1.467, .022, .102, .094, .138), (1.50, .022, .086, .080, .092), (1.535, .02, .07, .07, .075)]
    s.loft((0, 0, 0), (0, 1, 0), (0, 0, 1), T, .02); s.loft((0, 0, 0), (0, 1, 0), (0, 0, 1), [(.70, .004, .140, .135, .188), (.755, .004, .141, .136, .190), (.785, .004, .10, .10, .15)], .006, True)
    B("cone", (.045, 1.492, .022), (.176, 1.456, .016), .046, .050, k=.04); B("ell", (.198, 1.434, .012), (.068, .064, .068), k=.045, pts=(0,))
    P = lambda t: tuple(SH + (EL - SH) * t); Q = lambda t: tuple(EL + (WR - EL) * t)
    B("cone", P(.05), P(1), .0665, .0575, k=.045); B("cone", P(.96), Q(.80), .0565, .0465, k=.02); B("ell", tuple(EL + A([.006, 0, .010])), (.055, .058, .055), k=.02, pts=(0,)); B("can", Q(.74), Q(.955), .0475, .0445, k=.004); B("can", Q(.90), Q(1.2), .0362, k=.002, sub=True)
    # Hood with room in it, a rolled edge round the face, and a storm collar closed under the chin.
    e((0, 1.660, .030), (.121, .140, .142), .03); e((0, 1.690, .070), (.100, .105, .112), .04); e((0, 1.555, .034), (.122, .062, .112), .035); e((0, 1.500, .02), (.118, .05, .108), .04)
    e((0, 1.638, -.130), (.079, .106, .115), .014, True); e((0, 1.638, -.060), (.074, .098, .07), .012, True)
    for a in np.linspace(0, 2 * np.pi, 45)[:-1]:
        b = a + 2 * np.pi / 44; R = lambda q: (np.sin(q) * (.084 - .006 * np.cos(q)), 1.641 + np.cos(q) * .114, -.082 - .024 * np.cos(q) * (np.cos(q) > 0) + .006 * np.sin(q) ** 2); c(R(a), R(b), .0118, .0118, .007)
    B("cone", (.034, 1.522, -.098), (.038, 1.44, -.118), .0036, .0036, k=.002); B("ell", (.038, 1.432, -.121), (.0072, .013, .0072), k=.002, pts=(0,))
    P0 = np.arange(.80, 1.44, .105); z = np.linspace(-.05, -.2, 301); hit = [z[int(np.argmax(s.at(np.stack([np.full(301, -.008), np.full(301, y), z], 1)) > 0))] for y in P0]; [e((-.008, y, q), (.0062, .0062, .0042), .001) for y, q in zip(P0, hit)]
    return s
def leg_fold(P):
    x, y, z = P.T; s, fr, out, side, r = limb(P, HIP, KN, AN); k = side * 2.1; ang = np.arctan2(fr, out)
    F = .0068 * hump(s, TH + .005, .07) * (.42 - .58 * fr) * crease(s * 86 - ang * .9 + k) + .0040 * hump(s, .14, .10) * crease(s * 40 + ang * 1.4 + k) + .0062 * hump(s, TH + SN * .50, .062) * crease(s * 82 + ang * 1.2 + k * 1.3) + .003 * hump(s, .28, .06) * crease(s * 52 - ang + k)
    patch = np.maximum(np.abs(s - TH) - .085, np.abs(ang - 1.57) - .82); F += .0036 * ramp(.012, -.012, patch) - .003 * np.exp(-((out - .985) / .012) ** 2) * (np.abs(fr) < .3); return F.astype(np.float32)
def trousers():
    s = Cloth(leg_fold); B = s.both; s.loft((0, 0, 0), (0, 1, 0), (0, 0, 1), [(.80, .006, .122, .108, .150), (.86, .006, .134, .118, .172), (.93, .006, .128, .118, .170), (1.00, .008, .11, .105, .15)], .03)
    B("cone", (.092, .885, .002), tuple(KN), .082, .0655, k=.03); B("cone", tuple(KN + A([0, .01, 0])), (.108, .33, .012), .0655, .0635, k=.02); B("ell", (.108, .315, .014), (.069, .055, .069), k=.018, pts=(0,)); B("cone", (.108, .29, .016), (.109, .235, .018), .056, .046, k=.012); B("ell", (.098, .76, .028), (.078, .10, .068), k=.04, pts=(0,)); return s
def boot_fold(P):
    x, y, z = P.T; q = (y - .16) * .8 + (z + .02) * .6; return (.0026 * hump(y, .175, .045) * crease(y * 105 + z * 14) - .0022 * np.exp(-((z + .125 - (y - .06) * .5) / .0035) ** 2) * (y > .034) + .003 * ramp(.262, .270, y) + .0018 * hump(z, -.082, .018) * (y > .05) * crease(z * 190)).astype(np.float32)
def boot():
    """The right one. Welted sole with a heel, a hard toe, laces up the front."""
    s = Cloth(boot_fold); c, e = s.cone, s.ell; o = (.112, 0, .02); d = unit((.10, 0, -1))
    c((.109, .285, .018), (.110, .13, .024), .0585, .0465, .02); s.can((.109, .272, .018), (.109, .40, .018), .050, k=.003, sub=True)
    s.loft(o, d, (0, 1, 0), [(-.072, .055, .02, .02, .02), (-.062, .060, .052, .046, .034), (-.035, .068, .075, .055, .0405), (.0, .076, .085, .062, .0405), (.045, .068, .064, .055, .040), (.095, .054, .042, .041, .0455), (.140, .048, .032, .036, .0475), (.175, .044, .026, .030, .041), (.196, .040, .015, .018, .025), (.202, .04, .005, .005, .010)], .012)
    s.loft(o, d, (0, 1, 0), [(-.082, .016, .012, .012, .018), (-.070, .016, .015, .015, .037), (-.03, .016, .015, .015, .0445), (.03, .018, .013, .0115, .0415), (.095, .016, .0145, .0145, .050), (.150, .017, .014, .0145, .0515), (.190, .021, .011, .012, .040), (.212, .025, .006, .006, .016)], .002); s.loft(o, d, (0, 1, 0), [(-.079, .006, .008, .008, .03), (-.066, .006, .012, .0085, .041), (-.022, .006, .012, .0085, .0445), (-.018, .006, .010, .0085, .043)], .002)
    s.laces = []
    for y0, a in ((.262, 0), (.236, 0), (.210, 0), (.186, .05), (.166, .25), (.150, .55), (.138, .85), (.128, 1.05)):
        # Each lace lies on the leather, wherever that is.
        n = V(0, np.sin(a), -np.cos(a)); t = np.linspace(-.02, .16, 361); p0 = V(.111, y0 - .02 * a, -.012 - .05 * a); q = p0 + t[:, None] * n; i = int(np.argmax(s.at(q, False) > 0)); m = q[i]; w = .021; dn = V(0, -n[2], n[1]) * .007; s.laces.append((tuple(m - V(w, 0, 0) - dn - n * .004), tuple(m - n * -.001), tuple(m + V(w, 0, 0) + dn - n * .004)))
    for a, b, d in s.laces: c(a, b, .0034, .0034, .002); c(b, d, .0034, .0034, .002)
    return s
def hand_frame():
    d = unit(WR - EL); w = A([.0, .0, -1.]); w = unit(w - d * (w @ d)); n = np.cross(d, w); n = n if n[0] < 0 else -n; return d, w, unit(n)  # along the fingers, towards the thumb, out of the palm
FI = [(.0305, .0815, .0118), (.0102, .0890, .0122), (-.0105, .0850, .0118), (-.0305, .0705, .0108)]
def finger(i):
    d, w, n = hand_frame(); o, L, r = FI[i]; a = WR + d * (.094 - abs(i - 1.2) * .0045) + w * o; b = a + (d * .90 + n * .42 + w * o * .5) / 1.0 * L * .45; q = b + unit(d * .55 + n * .83 + w * o * .3) * L * .32; t = q + unit(d * .15 + n * .98) * L * .24; return a, b, q, t, r
def thumb(): d, w, n = hand_frame(); a = WR + d * .028 + w * .026 + n * .006; b = a + unit(d * .62 + w * .70 + n * .36) * .042; q = b + unit(d * .80 + w * .34 + n * .50) * .034; t = q + unit(d * .84 + w * .10 + n * .54) * .024; return a, b, q, t
def glove():
    d, w, n = hand_frame(); s = Cloth(); c, e = s.cone, s.ell; P = lambda *q: tuple(WR + d * q[0] + w * q[1] + n * q[2])
    s.can(P(-.050, 0, 0), P(.002, 0, 0), .0355, .0305, k=.008); s.can(P(-.016, 0, 0), P(-.006, 0, 0), .0335, k=.003)
    for o, l in ((.024, .088), (.009, .090), (-.007, .088), (-.022, .082)): c(P(.004, o * .72, 0), P(l, o * 1.05, -.001), .0178, .0165, .014)
    c(P(.012, .020, .012), P(.050, .026, .014), .0165, .013, .012); c(P(.016, -.018, .010), P(.066, -.024, .010), .0135, .0125, .012)
    for i in range(4): a, b, q, t, r = finger(i); c(tuple(a - d * .012), tuple(b), r, r * .97, .0045); c(tuple(b), tuple(q), r * .98, r * .92, .002); c(tuple(q), tuple(t), r * .92, r * .82, .002); e(tuple(a - n * .009), (r * .95,) * 3, .008)
    a, b, q, t = thumb(); c(tuple(a), tuple(b), .0170, .0140, .012); c(tuple(b), tuple(q), .0140, .0128, .002); c(tuple(q), tuple(t), .0128, .0108, .002); return s
def mask():
    """Full face piece: a rubber skirt, two round glasses in rims, a cup over nose and mouth, and a ribbed filter."""
    s = Cloth(); c, e, B = s.cone, s.ell, s.both; e((0, 1.640, -.030), (.080, .110, .096), .01); B("can", (.030, 1.671, -.070), (.0395, 1.673, -.134), .0375, .0335, k=.012); B("can", (.0385, 1.673, -.128), (.0402, 1.6733, -.139), .0355, .0350, k=.002); B("can", (.0395, 1.6732, -.1345), (.042, 1.6735, -.150), .0285, .0285, k=.001, sub=True); e((0, 1.612, -.108), (.044, .046, .040), .02); c((0, 1.66, -.118), (0, 1.70, -.108), .012, .010, .016); c((0, 1.545, -.085), (0, 1.575, -.108), .022, .026, .02)
    T = lambda t: tuple(A([0, 1.600, -.135]) + A([0, -.018, -.055]) * t); s.can(T(-.3), T(.12), .032, k=.008); s.can(T(.08), T(1), .0425, k=.003)
    for t in (.16, .44, .72): s.can(T(t), T(t + .13), .0458, k=.0012, edge=.0015)
    s.can(T(.93), T(1.3), .034, k=.0015, sub=True); s.can(T(.8), T(.985), .0075, k=.001); B("cone", (.058, 1.628, -.090), (.068, 1.624, -.094), .0125, .0125, k=.004); return s
def lenses(): s = Cloth(); s.both("ell", (.0390, 1.6731, -.1262), (.0292, .0292, .0135), k=.001, pts=(0,)); return s
def pack_fold(P): x, y, z = P.T; return (.0036 * hump(y, 1.10, .07) * crease(y * 60 + 1.4 * np.sin(x * 16)) + .0034 * hump(y, 1.27, .06) * crease(y * 44 + x * 20) - .003 * np.exp(-((np.abs(x) - .128) / .003) ** 2) * (z > .30) + .0024 * np.sin(np.abs(x) * 90) * (y > 1.44)).astype(np.float32)
def pack():
    """The bag, a lid, a pocket, side pockets and a rolled blanket on top."""
    s = Cloth(pack_fold); c, e, B = s.cone, s.ell, s.both; s.bag((0, 1.205, .222), (.150, .190, .082), .02, soft=.75); s.bag((0, 1.375, .240), (.154, .036, .090), .006, soft=.8); s.bag((0, 1.345, .318), (.120, .052, .014), .012, soft=.9); s.bag((0, 1.135, .322), (.105, .085, .030), .008, soft=.8); s.bag((0, 1.195, .330), (.108, .022, .030), .004, soft=.8); B("ell", (.158, 1.12, .235), (.030, .095, .055), k=.008, pts=(0,))
    c((-.150, 1.452, .235), (.150, 1.452, .235), .050, .050, .006); B("cone", (.150, 1.452, .235), (.154, 1.452, .235), .038, .038, k=.003); return s
def straps(body):
    """Webbing laid on the coat itself: from the pack over the shoulders, back under the arms, and a belt."""
    def ride(o, d, lift):
        o, d = A(o, float), unit(d); t = np.linspace(.02, .34, 240); D = body.at(o + t[:, None] * d, False); i = int(np.argmax(D > 0)); return o + d * (t[i] - D[i] + lift)
    out = []
    def ribbon(pts, w, th, tag, close=False):
        P = A(pts); n = len(P); T = np.gradient(P, axis=0) if not close else np.roll(P, -1, 0) - np.roll(P, 1, 0); T = norm(T); e = 2e-3; G = np.stack([body.at(P + V(*(e if j == i else 0 for j in range(3))), False) - body.at(P - V(*(e if j == i else 0 for j in range(3))), False) for i in range(3)], 1); G = norm(G - T * np.einsum('ij,ij->i', G, T)[:, None]); S = np.cross(T, G); prof = [(-1, 0), (-1, .7), (-.86, 1), (.86, 1), (1, .7), (1, 0)]; v = np.concatenate([P + S * (a * w / 2) + G * (b * th) for a, b in prof]); m = len(prof); f = []
        for j in range(m):
            for i in range(n if close else n - 1): a, b = j * n + i, j * n + (i + 1) % n; c, d = ((j + 1) % m) * n + i, ((j + 1) % m) * n + (i + 1) % n; f += [(a, b, c), (b, d, c)]
        f = A(f); g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); mid = v[f].mean(1); near = np.linalg.norm(mid[:, None] - P[None], axis=2).argmin(1); f = f if np.einsum('ij,ij->i', g, mid - P[near] - G[near] * th * .5).sum() > 0 else f[:, ::-1]; out.append((v, f, tag))
    for m in (1, -1):
        over = [ride((m * (.104 + .036 * np.exp(-((a - .05) / .75) ** 2)), 1.30, .012), (0, np.cos(a), -np.sin(a)), .005) for a in np.linspace(-.98, 1.95, 17)]; ribbon(over, .044, .0085, "pad")
        p = over[-1]; under = [p + A([0, .012, 0])] + [ride((0, y, .012), (m * np.sin(a), 0, -np.cos(a)), .004) for a, y in zip(np.linspace(np.arctan2(abs(p[0]), .13) + .03, 2.30, 9), np.linspace(p[1] - .012, 1.055, 9))]; ribbon(under, .021, .0035, "web")
        q = over[-3]; out.append(buckle(q + A([0, .0, -.004]), .024, .017, .007, "clip"))
    ribbon([ride((0, 1.012 + .006 * np.cos(a), .010), (np.sin(a), 0, -np.cos(a)), .004) for a in np.linspace(0, 2 * np.pi, 29)[:-1]], .036, .0055, "web", True); f = ride((0, 1.018, .01), (0, 0, -1), .009); out.append(buckle(f, .030, .020, .008, "clip"))
    ribbon([ride((0, 1.315, .012), (np.sin(a), 0, -np.cos(a)), .010) for a in np.linspace(-.70, .70, 13)], .017, .003, "web"); out.append(buckle(ride((0, 1.315, .012), (0, 0, -1), .013), .017, .012, .006, "clip"))
    for x in (-.075, .075): v = A([[x + a * .009, y, z + b] for y, z in ((1.415, .322), (1.36, .338), (1.29, .338), (1.225, .366), (1.20, .366), (1.10, .358), (1.045, .345)) for a, b in ((-1, 0), (-1, .004), (1, .004), (1, 0))]); f = A([(i * 4 + j, i * 4 + j + 1, i * 4 + j + 4) if t else (i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4) for i in range(6) for j in range(3) for t in (1, 0)]); g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); out.append((v, f if g[:, 2].sum() > 0 else f[:, ::-1], "back")); out.append(buckle(A([x, 1.262, .358]), .013, .012, .006, "backclip"))
    for x in (-.095, .095): R = [(1.452 + np.cos(a) * .0525, .235 + np.sin(a) * .0525) for a in np.linspace(0, 2 * np.pi, 17)[:-1]]; v = A([[x + a * .010, y, z] for y, z in R for a in (-1, 1)]); f = A([q for i in range(16) for q in ((2 * i, 2 * i + 1, 2 * ((i + 1) % 16)), (2 * i + 1, 2 * ((i + 1) % 16) + 1, 2 * ((i + 1) % 16)))]); g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); mid = v[f].mean(1) - A([x, 1.452, .235]); out.append((v, f if np.einsum('ij,ij->i', g, mid).sum() > 0 else f[:, ::-1], "back"))
    return out
def buckle(p, w, h, t, tag): v = A([[p[0] + a * w, p[1] + b * h, p[2] + c * t] for c, k in ((0, 1), (1, .8), (-1, .8)) for a, b in ((-k, -k), (k, -k), (k, k), (-k, k))]); f = [(4, 6, 5), (4, 7, 6), (8, 9, 10), (8, 10, 11)]; [f.extend([(q * 4 + i, j * 4 + i, q * 4 + (i + 1) % 4), (q * 4 + (i + 1) % 4, j * 4 + i, j * 4 + (i + 1) % 4)]) for q, j in ((1, 0), (0, 2)) for i in range(4)]; f = A(f); g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); m = np.einsum('ij,ij->i', g, v[f].mean(1) - p) < 0; f[m] = f[m][:, ::-1]; return v, f, tag

# ---- how much each bone moves each spot --------------------------------------------------------------------------
NAMES = [*JOINTS]
def skeleton():
    J = dict(JOINTS); d, w, n = hand_frame(); fa = np.mean([finger(i)[0] for i in range(4)], 0); fb = np.mean([finger(i)[1] for i in range(4)], 0); ta = thumb()[0]
    for q, m in (("R", 1), ("L", -1)):
        M = lambda p: tuple(float(v) for v in (p[0] * m, p[1], p[2])); J.update({"clav" + q: ("chest", M((.035, 1.452, .004))), "arm" + q: ("clav" + q, M(SH)), "fore" + q: ("arm" + q, M(EL)), "hand" + q: ("fore" + q, M(WR)), "fing" + q: ("hand" + q, M(fa)), "tip" + q: ("fing" + q, M(fb)), "thumb" + q: ("hand" + q, M(ta)), "thigh" + q: ("hips", M(HIP)), "shin" + q: ("thigh" + q, M(KN)), "foot" + q: ("shin" + q, M(AN)), "toe" + q: ("foot" + q, M((.120, .030, -.082)))})
    return J
J = skeleton(); NAMES = list(J); ID = {n: i for i, n in enumerate(NAMES)}
def spread(v, kind):
    """Worked out from where a spot is on the body, the same way for every garment, so layers move together."""
    x, y, z = v.T.astype(float); ax = np.abs(x); W = np.zeros((len(v), len(NAMES))); R = x > 0
    def put(n, w): W[:, ID[n]] += w
    def pair(n, w): W[R, ID[n + "R"]] += w[R] if w.ndim else w; W[~R, ID[n + "L"]] += w[~R] if w.ndim else w
    def trunk(k):
        a, b, c, d = ramp(1.0, 1.12, y), ramp(1.13, 1.31, y), ramp(1.465, 1.535, y), ramp(1.545, 1.605, y + .10 * np.clip(.06 - z, -.05, .1)); put("hips", k * (1 - a)); put("spine", k * a * (1 - b)); put("chest", k * b * (1 - c)); put("neck", k * c * (1 - d)); put("head", k * d)
    if kind == "coat":
        q = np.stack([ax, y, z], 1); n = unit((.86, -.42, 0)); u = (q - A([.174, 1.396, .012])) @ n; u = np.where(y < 1.36, (ax - (.192 + (1.36 - y) * .32)) * .9 + .02, u); arm = ramp(-.034, .046, u); s = (q - EL) @ unit(WR - EL) * .5 + (q - EL) @ unit(EL - SH) * .5; fo = ramp(-.050, .050, s) * (arm > .5)
        cl = (1 - arm) * ramp(.05, .13, ax) * ramp(1.33, 1.43, y) * ramp(1.53, 1.47, y) * .8; low = ramp(.945, .785, y); fr = z / np.hypot(x * .7, z + 1e-6); th = low * (1 - arm) * (.95 - .08 * ramp(-.2, .7, fr)); mid = ramp(-.055, .055, x); pair("arm", arm * (1 - fo)); pair("fore", arm * fo); pair("clav", cl); W[:, ID["thighR"]] += th * mid; W[:, ID["thighL"]] += th * (1 - mid); trunk(np.clip(1 - arm - cl - th, 0, 1))
    elif kind == "legs":
        t = ramp(.945, .775, y + .10 * np.clip(.05 - ax, 0, .05) * 6); mid = ramp(-.022, .022, x); q = np.stack([ax, y, z], 1); s = (q - KN) @ unit(AN - HIP); k = ramp(-.052, .052, s); W[:, ID["thighR"]] += t * (1 - k) * mid; W[:, ID["thighL"]] += t * (1 - k) * (1 - mid); pair("shin", t * k); put("hips", 1 - t)
    elif kind == "boot": a = ramp(.165, .085, y - .35 * np.clip(z - .02, -.1, .1) * 0); t = ramp(-.062, -.096, z) * (y < .11); pair("shin", 1 - a); pair("foot", a * (1 - t)); pair("toe", a * t)
    elif kind == "glove":
        q = np.stack([ax, y, z], 1); d, w, n = hand_frame(); s = (q - WR) @ d; D = np.stack([np.min([np.linalg.norm(q - (a + np.clip((q - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)[:, None] * (b - a)), axis=1) for a, b in zip(g[:3], g[1:4])], 0) for g in [(*finger(i)[:4],) for i in range(4)] + [thumb()]], 1); th = (D[:, 4] < D[:, :4].min(1)) & (((q - WR) @ w > .030) | (s > .055)) & (s > .02)
        fa, fb = A(J["fingR"][1]), A(J["tipR"][1]); f = ramp(-.010, .012, (q - fa) @ d) * ~th; g = ramp(-.007, .007, (q - fb) @ unit(fb - fa)) * ~th; t = th * ramp(-.004, .018, (q - A(J["thumbR"][1])) @ unit(thumb()[1] - thumb()[0])); wr = ramp(-.034, -.006, s); pair("fore", 1 - wr); pair("hand", wr * (1 - np.maximum(f, t))); pair("fing", wr * f * (1 - g)); pair("tip", wr * f * g); pair("thumb", wr * t)
    elif kind == "head": put("head", np.ones(len(v)))
    elif kind == "pack": put("pack", np.ones(len(v)))
    j = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, j, 1); w[w < .02] = 0; return j, w / np.maximum(w.sum(1, keepdims=True), 1e-9)

LACES = []
def build(fine=1.0):
    """Puts everything together. Colors: for cloth the player picks, only light and dark. For the rest, the color itself. The last number is how dull it is."""
    C, L, B, G, M, N, K = coat(), trousers(), boot(), glove(), mask(), lenses(), pack(); LACES[:] = B.laces; parts = []; flip = lambda v, f: (v * V(-1, 1, 1), f[:, ::-1])
    def add(name, kind, vf, wear, col, dull, tris, cover=(), deep=.007):
        v, f = vf; v = v.astype(np.float32); hid = np.zeros(len(v), bool)
        for o in cover: hid |= o.at(v) < -deep
        f = f[~hid[f].all(1)]; use, inv = np.unique(f, return_inverse=True); v = v[use]; f = inv.reshape(-1, 3); parts.append(dict(name=name, kind=kind, v=v, f=f, wear=wear, col=col, dull=dull, tris=tris)); print(name, len(v), len(f))
    h = .0042 * fine; add("coat", "coat", C.skin((-.57, .70, -.24), (.57, 1.86, .26), h), 0, (1, 1, 1), 1, (2750, 800, 210), (M,), .012)
    add("trousers", "legs", L.skin((-.24, .20, -.16), (.24, 1.0, .19), h), 1, (1, 1, 1), 1, (1150, 330, 110), (C, B, Mirror(B)), .004)
    b = B.skin((.03, -.01, -.23), (.21, .31, .14), .0034 * fine); [add("boot", "boot", q, -1, (.075, .053, .036), .62, (660, 180, 44), (L,), .012) for q in (b, flip(*b))]
    g = G.skin((.41, .80, -.17), (.59, 1.04, .05), .0021 * fine); [add("glove", "glove", q, -1, (.062, .052, .043), .7, (860, 210, 40), (C,), .004) for q in (g, flip(*g))]
    add("mask", "head", M.skin((-.12, 1.50, -.23), (.12, 1.78, .08), .0030 * fine), 2, (1, 1, 1), .55, (980, 260, 60), (C,), .003); add("glass", "head", N.skin((-.09, 1.62, -.16), (.09, 1.72, -.10), .0021), -1, (.012, .014, .016), .05, (150, 48, 12), (M,), .001)
    add("pack", "pack", K.skin((-.22, .96, .10), (.22, 1.53, .40), .0044 * fine), 3, (1, 1, 1), 1, (1050, 300, 90), (C,), .004)
    for v, f, tag in straps(C): add(tag, "pack" if tag.startswith("back") else "coat", (v, f), -1, (.062, .056, .043) if tag == "pad" else (.03, .03, .031) if "clip" in tag else (.10, .088, .062), .45 if "clip" in tag else .95, (9999, max(8, int(len(f) * .3)), 0 if "clip" in tag or tag == "back" else max(8, int(len(f) * .1))))
    return parts, [C, L, B, Mirror(B), G, Mirror(G), M, K]
class Mirror:
    def __init__(s, o): s.o = o
    def at(s, P, folds=True): return s.o.at(np.asarray(P) * V(-1, 1, 1), folds)
def player(fine=1.0):
    parts, solids = build(fine); out = dict(v=[], n=[], c=[], u=[], j=[], w=[], f=[]); groups = []; n0 = f0 = 0
    for p in parts:
        v, f = p["v"], p["f"]; n = normals(v, f); j, w = spread(v, p["kind"]); P = v.astype(np.float32)
        near = lambda h: np.min([o.at(P + n * h, False) for o in solids], 0) / h
        ao = np.clip(.5 * near(.018) + .5 * near(.055), 0, 1); shade = .48 + .52 * ao ** .8; col = np.tile(A(p["col"], float), (len(v), 1)); k = np.ones(len(v)); x, y, z = v.T
        if p["name"] == "coat": k = 1 + 11 * np.clip(coat_fold(P), -.008, .004); hood = (np.hypot(x / .080, (y - 1.64) / .108) < 1) & (z < -.02) & (z > -.11) & (y > 1.52); k = np.where(hood, k * .45, k) * (1 - .22 * ramp(.86, .76, y))
        if p["name"] == "trousers": k = (1 + 11 * np.clip(leg_fold(P), -.008, .004)) * (1 - .25 * ramp(.42, .27, y)) * (1 - .10 * ramp(.075, 0, np.abs(y - .5)) * (z < -.03))
        if p["name"] == "boot": sole = y < .031; col[sole] = (.022, .021, .02); k = 1 - .3 * ramp(.10, .03, y); lace = B_LACE(P); col[lace] = (.13, .11, .08)
        if p["name"] == "mask": can = (np.hypot(x, y - 1.590) < .052) & (z < -.1395 + (y - 1.59) * -.3) & (np.abs(x) < .05) & (y < 1.645); col[can] = (.105, .110, .098); p["own"] = can; grill = can & (z < -.180) & (np.hypot(x, y - 1.583) < .0325); col[grill] = (.03, .031, .03)
        if p["name"] == "pack": k = 1 + 13 * np.clip(pack_fold(P), -.008, .004); roll = np.hypot(y - 1.452, z - .235) < .056; col[roll] = (.115, .105, .085); p["own"] = roll & (y > 1.408)
        c = col * (shade * k)[:, None]; u = np.zeros((len(v), 4)); 
        if p["wear"] >= 0: u[:, p["wear"]] = 1
        if p.get("own") is not None: u[p["own"]] = 0
        if p.get("own") is not None: c = np.where(p["own"][:, None], c, (shade * k)[:, None])
        out["v"].append(v); out["n"].append(n); out["c"].append(np.concatenate([np.clip(c, 0, 1), np.full((len(v), 1), p["dull"])], 1)); out["u"].append(u); out["j"].append(j); out["w"].append(w); out["f"].append(f + n0); groups.append([f0, len(f), *p["tris"]]); n0 += len(v); f0 += len(f)
    d = {k: np.round(np.concatenate(q), 5).ravel().tolist() for k, q in out.items() if q}; d["groups"] = groups; d["bones"] = [dict(name=k, parent=J[k][0], head=list(J[k][1])) for k in NAMES]; pathlib.Path("assets-raw/built/player.json").write_text(json.dumps(d)); print("player", n0, "verts", f0, "tris")
def B_LACE(P):
    s = Cloth(); [(s.cone(a, b, .0040, .0040, .001), s.cone(b, d, .0040, .0040, .001)) for a, b, d in LACES]; return s.at(np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], 1)) < .001
