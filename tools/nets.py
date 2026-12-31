"""Turns a field of distances into a smooth surface (naive surface nets). Used where scikit-image is not installed."""
import numpy as np
def marching_cubes(D, level=0, spacing=(1, 1, 1), gradient_direction='ascent'):
    D = D - level; S = D < 0; n = np.array(D.shape); near = np.zeros(n - 1, np.int8)
    for i in (0, 1):
        for j in (0, 1):
            for k in (0, 1): near += S[i:n[0] - 1 + i, j:n[1] - 1 + j, k:n[2] - 1 + k]
    C = np.argwhere((near > 0) & (near < 8)); ids = np.full(n - 1, -1, np.int64); ids[tuple(C.T)] = np.arange(len(C)); P = np.zeros((len(C), 3), np.float64); W = np.zeros(len(C))
    corner = np.array([[i, j, k] for i in (0, 1) for j in (0, 1) for k in (0, 1)])
    for a in range(8):
        for ax in range(3):
            if corner[a][ax]: continue
            p, q = C + corner[a], C + corner[a]; q = q.copy(); q[:, ax] += 1; d0, d1 = D[tuple(p.T)], D[tuple(q.T)]; m = (d0 < 0) != (d1 < 0); t = d0[m] / (d0[m] - d1[m]); P[m] += corner[a]; P[m, ax] += t; W[m] += 1
    v = (C + P / W[:, None]) * np.array(spacing); F = []
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3; a = [slice(None)] * 3; b = [slice(None)] * 3; a[ax] = slice(0, -1); b[ax] = slice(1, None); E = np.argwhere(S[tuple(a)] != S[tuple(b)]); E = E[(E[:, u] > 0) & (E[:, w] > 0) & (E[:, u] < n[u] - 1) & (E[:, w] < n[w] - 1)]
        def cell(du, dw): c = E.copy(); c[:, u] -= du; c[:, w] -= dw; return ids[tuple(c.T)]
        q = np.stack([cell(1, 1), cell(0, 1), cell(0, 0), cell(1, 0)], 1); flip = S[tuple(E.T)]; q[~flip] = q[~flip][:, ::-1]; F += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    return v.astype(np.float32), np.concatenate(F), None, None
class PchipInterpolator:
    """A curve through points that never overshoots them."""
    def __init__(s, x, y):
        x, y = np.asarray(x, float), np.asarray(y, float); h = np.diff(x); d = np.diff(y) / h; m = np.zeros(len(x))
        for i in range(1, len(x) - 1):
            if d[i - 1] * d[i] > 0: a, b = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; m[i] = (a + b) / (a / d[i - 1] + b / d[i])
        def end(h0, h1, d0, d1):
            e = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1); return 0 if e * d0 <= 0 else 3 * d0 if d0 * d1 <= 0 and abs(e) > 3 * abs(d0) else e
        if len(x) > 2: m[0], m[-1] = end(h[0], h[1], d[0], d[1]), end(h[-1], h[-2], d[-1], d[-2])
        else: m[:] = d[0]
        s.x, s.y, s.m = x, y, m
    def __call__(s, g):
        i = np.clip(np.searchsorted(s.x, g) - 1, 0, len(s.x) - 2); h = s.x[i + 1] - s.x[i]; t = (g - s.x[i]) / h; return s.y[i] * (1 + 2 * t) * (1 - t) ** 2 + s.m[i] * h * t * (1 - t) ** 2 + s.y[i + 1] * t * t * (3 - 2 * t) + s.m[i + 1] * h * t * t * (t - 1)
