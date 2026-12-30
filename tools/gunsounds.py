"""Builds everything the guns sound like from real recordings: the blast, what is left of it far away, and each hand movement. Nothing here is synthesized."""
import json, pathlib, subprocess, numpy as np
from concurrent.futures import ThreadPoolExecutor
FF = r"C:\Program Files\CP3\ffmpeg.exe"; SR = 44100; OUT = pathlib.Path("public/audio"); LIB = pathlib.Path("assets-raw/guns/x/Prepared SFX Library"); H = pathlib.Path("assets-raw/guns/hand"); OGA = pathlib.Path("assets-raw/sounds/oga"); X = OGA / "x"
def load(p, ss=0, t=None, ch=1, speed=1.0):
    p = pathlib.Path(p); p = p if p.exists() else next(p.parent.rglob(p.name)); a = [FF, "-v", "error", "-ss", str(ss)] + (["-t", str(t)] if t else []) + ["-i", str(p)] + (["-af", f"aresample={SR},asetrate={int(SR * speed)},aresample={SR}"] if speed != 1 else []) + ["-ar", str(SR), "-ac", str(ch), "-f", "f32le", "-"]
    x = np.frombuffer(subprocess.run(a, capture_output=True, check=True).stdout, np.float32).copy(); return x.reshape(-1, 2) if ch == 2 else x
def shape(n, a, b): e = np.ones(n); i, j = int(a * SR), min(n, int(b * SR)); e[:i] = np.linspace(0, 1, i); e[n - j:] *= np.linspace(1, 0, j) ** 1.5; return e
def fade(x, a=.002, b=.06): e = shape(len(x), a, b); return x * (e[:, None] if x.ndim > 1 else e)
def peak(x, db): return x * (10 ** (db / 20) / (np.abs(x).max() + 1e-9))
def eq(x, f): X_ = np.fft.rfft(x, axis=0); w = np.fft.rfftfreq(len(x), 1 / SR); g = f(w); return np.fft.irfft(X_ * (g[:, None] if x.ndim > 1 else g), len(x), axis=0)
low = lambda c, o=4: lambda f: 1 / np.sqrt(1 + (f / c) ** (2 * o)); chest = lambda db: lambda f: (1 + (10 ** (db / 20) - 1) / (1 + (f / 170) ** 2)) * np.clip(f / 28, 0, 1)
def add(*xs):
    n = max(len(x) + int(d * SR) for x, d in xs); y = np.zeros((n,) + xs[0][0].shape[1:])
    for x, d in xs: i = int(d * SR); y[i:i + len(x)] += x
    return y
def start(x): m = np.abs(x).max(1) if x.ndim > 1 else np.abs(x); return max(0, int(np.argmax(m > m.max() * .12)) - 40)
def loudest(x): return max(0, int(np.argmax(np.abs(x).max(1) if x.ndim > 1 else np.abs(x))) - 60)
crack = lambda db: lambda f: 1 + (10 ** (db / 20) - 1) / (1 + (2200 / np.maximum(f, 1)) ** 3)
# Where each shot starts in the library, in seconds: two or more from beside the gun, two or more from further off.
SHOTS = {"pistol": (("1911/A_42P", (.94, 5.0)), ("1911/A_34P", (2.5, 7.6)), 5, 1.9), "shotgun": (("Model 12/K_22P", (.84, 7.44)), ("Mossberg/N_26P", (.78, 4.57)), 8, 2.8), "rifle": (("Mosin Nagant/M_21P", (1.03, 5.01, 9.15)), ("Mosin Nagant/M_26P", (1.13, 6.1, 10.74)), 9, 3.2)}
def blast(kind, i):
    """Your own shot: the crack beside the gun, the ground and trees answering it, pushed until the front of it is a wall."""
    (nf, ns), (mf, ms), drive, dur = SHOTS[kind]; n = load(LIB / f"{nf}.wav", ns[i % len(ns)] - .12, 2.4, 2); m = load(LIB / f"{mf}.wav", ms[(i + 1) % len(ms)] - .12, dur + .3, 2); n, m = eq(n[start(n):], crack(13)), eq(m[loudest(m):], crack(6))
    boom = load(LIB / f"{mf}.wav", ms[i % len(ms)] - .12, dur, 2, .58); boom = eq(boom[loudest(boom):], low(420, 2)); x = add((peak(n, 0), 0), (peak(m, 0) * .55, .004), (peak(boom, 0) * (.5 if kind == "pistol" else .85), .002)); x = peak(eq(x, chest(4)), 0); t = np.arange(len(x)) / SR
    # The library was recorded with the needle safely low. Ears hear a gun as a wall that falls away slowly, so the fall is reshaped to that.
    w = int(.008 * SR); e = np.sqrt(np.convolve((x ** 2).mean(1), np.ones(w) / w, "same") + 1e-9); hold = {"pistol": .045, "shotgun": .085, "rifle": .07}[kind]; want = .5 * np.where(t < hold, 1, .2 + .8 * np.exp(-(t - hold) / (.06 if kind == "pistol" else .1))) * np.exp(-np.maximum(0, t - hold) / (.5 if kind == "pistol" else .85)); g = np.minimum(want / e, 26); g = np.convolve(g, np.ones(w) / w, "same"); x = x * g[:, None]
    return fade(peak(np.tanh(x * 10 ** (drive / 20)), -2.4)[: int(dur * SR)], .0003, dur * .5)
def distant(kind, i):
    """The same gun across a valley: the crack is gone, a thump is left and the tree line sends it back."""
    _, (mf, ms), _, dur = SHOTS[kind]; m = load(LIB / f"{mf}.wav", ms[i % len(ms)] - .12, dur + .4); m = eq(peak(m[loudest(m):], 0), low(1500, 2)); r = np.random.default_rng(i + len(kind)); y = [(m, 0)] + [(eq(m, low(c, 2)) * g, d + r.uniform(-.05, .05)) for d, g, c in ((.42, .4, 900), (.78, .3, 700), (1.3, .2, 520), (1.9, .12, 420))]
    x = add(*y); return fade(peak(np.tanh(peak(x, 8)), -1)[: int((dur + 1.6) * SR)], .001, 1.8)
hand = lambda p, a=0, t=None, db=-6, s=1.0, b=.05: (lambda: fade(peak(load(p, a, t, 1, s), db), .002, b)); WM = lambda n: X / "100-CC0-wood-metal-SFX" / f"{n}.ogg"; SF = lambda n: X / "100-CC0-SFX_0" / f"{n}.ogg"; SG = lambda n: X / "shotgunsounds" / "ShotgunSounds" / f"{n}.mp3"
def bounce(p, s, seed): x = peak(load(p, 0, None, 1, s), 0); r = np.random.default_rng(seed); return fade(peak(add((x, 0), (x * .45, .13 + r.uniform(0, .05)), (x * .24, .24 + r.uniform(0, .05)), (x * .12, .31 + r.uniform(0, .05))), -9), .001, .2)
def ring():
    """Ears after a shot. A wet finger on a wine glass, sped up until it sits where ringing ears do."""
    out = np.zeros(int(10 * SR))
    for f, a, s, g in (("glass4_D5_Slow_2_Main", 1.5, 9.4, 1), ("glass4_D5_Fast_1_Main", 2, 10.1, .5)):
        x = load(H / f"{f}.wav", a, None, 1, s); x = x[: int(len(x) * .8)]; c = len(x) // 3; w = np.linspace(0, np.pi / 2, c); x[:c] *= np.sin(w); x[-c:] *= np.cos(w); p = 0
        while p < len(out): k = min(len(x), len(out) - p); out[p:p + k] += x[:k] * g; p += len(x) - c
    return fade(peak(eq(out, lambda f: 1 / (1 + (2500 / np.maximum(f, 1)) ** 6)), -6), .02, 1)
S = {**{k: [lambda k=k, i=i: blast(k, i) for i in range(3)] for k in SHOTS}, **{k + "_far": [lambda k=k, i=i: distant(k, i) for i in range(2)] for k in SHOTS},
 "mag_out": [hand(H / "reload.wav", .06, .36, -8)], "mag_in": [hand(H / "clipload1.wav", 0, None, -5), hand(H / "clipload2.wav", 0, None, -5)], "slide": [hand(H / "reload.wav", .98, .5, -5), hand(OGA / "gunreload1.wav", 1.2, .38, -5)],
 "break_open": [lambda: fade(peak(add((peak(load(WM("lock_open_01"), 0, .5), -6), 0), (peak(load(SG("Rack"), .58, .4), -4), .07)), -5), .002, .1)], "break_close": [lambda: fade(peak(add((peak(load(SG("Shell in Chamber"), 1.03, .45), -3), 0), (peak(load(WM("metal_close_01"), 0, .4), -9), .03)), -4), .002, .1)],
 "shell_in": [hand(SG("First Shell"), .32, .5, -7), hand(SG("Subsequent Shells"), .64, .5, -7), hand(SG("Subsequent Shells"), .98, .42, -7)], "bolt_open": [hand(H / "equipment_clicks3.wav", .16, .42, -6)], "bolt_close": [hand(H / "equipment_clicks3.wav", 1.42, .35, -5)], "round_in": [hand(H / "singlebullet1.wav", .1, None, -7), hand(H / "clipload2.wav", 0, None, -8, 1.15)],
 "casing": [lambda f=f, s=s, i=i: bounce(f, s, i) for i, (f, s) in enumerate(((SF("metal_02"), 1.35), (SF("metal_11"), 1.3), (WM("metal_hit_05"), 1.4)))], "hull": [lambda f=f, i=i: peak(eq(bounce(WM(f), .9, i), low(2600, 2)), -13) for i, f in enumerate(("wood_misc_02", "wood_misc_05"))],
 "wings": [lambda a=a: fade(peak(load(H / "bsb_1067.mp3", a, 5.5), -5), .05, 1.6) for a in (0, 9.2)], "ring": [ring], "gun_empty": [hand(H / "equipment_clicks3.wav", .86, .2, -8), hand(H / "equipment_clicks3.wav", .19, .2, -8)], "gun_ready": [hand(H / "assaultriflereload1_0.wav", .2, .5, -9)],
 "impact_wood": [hand(WM(f"wood_hit_0{i}"), 0, .6, -4, 1.12) for i in (1, 4, 7)], "impact_dirt": [lambda f=f: fade(peak(eq(load(SF(f), 0, .5, 1, .8), low(1800, 2)), -5), .001, .2) for f in ("hit_01", "hit_03")],
 "work": [hand(WM(f"tools_0{i}"), 0, 1.6, -7) for i in (1, 3, 5, 7)] + [hand(WM("tools_11"), 0, 1.6, -7)], "fiddle": [hand(SF(f"tools_0{i}"), 0, 1.4, -11) for i in (1, 2, 4)]}
if __name__ == "__main__":
    def go(kv):
        k, fs = kv; info = []
        for i, f in enumerate(fs):
            x = f().astype(np.float32); ch = 2 if x.ndim > 1 else 1; subprocess.run([FF, "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", str(ch), "-i", "-", "-c:a", "libmp3lame", "-b:a", "160k" if ch == 2 else "96k", str(OUT / f"{k}_{i}.mp3")], input=x.tobytes(), check=True); m = x.mean(1) if ch == 2 else x; info.append(f"{len(x) / SR:.2f}s first 100ms {20 * np.log10(np.sqrt((m[:4410] ** 2).mean()) + 1e-9):.0f} dB, at .4 s {20 * np.log10(np.sqrt((m[17640:22050] ** 2).mean()) + 1e-9) if len(m) > 22050 else -99:.0f}, at 1 s {20 * np.log10(np.sqrt((m[44100:48510] ** 2).mean()) + 1e-9) if len(m) > 48510 else -99:.0f}")
        return k, len(fs), info
    with ThreadPoolExecutor(8) as ex: res = list(ex.map(go, S.items()))
    ix = json.loads((OUT / "index.json").read_text()); ix = {k: v for k, v in ix.items() if k not in ("reload", "reload_shells")}
    for k, n, info in res: ix[k] = {"n": n, "loop": False}; print(k, info)
    (OUT / "index.json").write_text(json.dumps(ix))
