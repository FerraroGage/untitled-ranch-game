"""Packs the upper half of two real skies (day and moonlit night) as square-root encoded WebP."""
import numpy as np; from PIL import Image
def hdr(p):
    b = open(p, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); h, w = int(b[i:j].split()[1]), int(b[i:j].split()[3]); o = j + 1; out = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        o += 4
        for c in range(4):
            x = 0
            while x < w:
                n = b[o]; o += 1
                if n > 128: n -= 128; out[y, x:x + n, c] = b[o]; o += 1
                else: out[y, x:x + n, c] = np.frombuffer(b, np.uint8, n, o); o += n
                x += n
    return out[..., :3] * np.exp2(out[..., 3:].astype(np.float32) - 136)
for name, src, k in (("day", "overcast_soil", 6.0), ("night", "kloppenheim_07", 5.0)):
    a = hdr(f"assets-raw/hdri/{src}.hdr"); h = a.shape[0]; up = a[:h // 2]; l = up @ np.array([.2126, .7152, .0722]); m = np.median(l)
    # Hide the distant field, trees and town lights along the horizon behind the sky just above them.
    cut = int(h * .455); band = up[cut - 24:cut].mean(0); band = np.apply_along_axis(lambda v: np.convolve(np.concatenate([v[-80:], v, v[:80]]), np.ones(161) / 161, "valid"), 0, band)
    if name == "night": g = band.mean(1, keepdims=True); band = g * np.array([.9, .97, 1.1]); g2 = up @ np.array([.3, .5, .2]); warm = np.clip((up[..., 0] - up[..., 2]) / (g2 + 1e-6), 0, 1)[..., None]; up = up * (1 - warm) + g2[..., None] * np.array([.85, .96, 1.12]) * .7 * warm
    t = np.clip((np.arange(h // 2) - (cut - 60)) / 60, 0, 1)[:, None, None]; up = up * (1 - t) + band[None] * t
    e = np.sqrt(np.clip(up / (m * k), 0, 1)); Image.fromarray((e * 255 + .5).astype(np.uint8)).save(f"public/tex/sky_{name}.webp", quality=96, method=6); print(name, a.shape, m, np.unravel_index(l[:h // 4 + 200].argmax(), l.shape))
