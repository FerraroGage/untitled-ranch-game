"""Animals, farming, hunting and the meadow, cut from real recordings into public/audio. Nothing here is synthesized. Name sounds on the command line to rebuild only those."""
import json, pathlib, subprocess, sys, numpy as np
FF = r"C:\Program Files\CP3\ffmpeg.exe"; SR = 44100; OUT = pathlib.Path("public/audio"); R = pathlib.Path("assets-raw/sounds")
I = lambda n: R / "inat" / n; U = lambda n: R / "red" / f"{n}.wav"; Q = lambda n: R / f"life/rustle/rustle/rustle{n:02d}.flac"; K = lambda n: R / f"life/rpg/OGG/{n}.ogg"; L = lambda n: R / "life" / n; B = lambda n: R / f"bsb/{n:04d}.mp3"
def load(p, a=0, t=None, s=1.0):
    x = np.frombuffer(subprocess.run([FF, "-v", "error", "-ss", str(a)] + (["-t", str(t)] if t else []) + ["-i", str(p)] + (["-af", f"aresample={SR},asetrate={int(SR * s)},aresample={SR}"] if s != 1 else []) + ["-ar", str(SR), "-ac", "1", "-f", "f32le", "-"], capture_output=True, check=True).stdout, np.float32).astype(float); return x
def band(x, lo, hi=16000, o=4): n = len(x); f = np.fft.rfftfreq(n * 2, 1 / SR); return np.fft.irfft(np.fft.rfft(x, n * 2) / np.sqrt(1 + (lo / np.maximum(f, 1)) ** (2 * o)) / np.sqrt(1 + (f / hi) ** (2 * o)), n * 2)[:n]
def fade(x, a=.003, b=.08): x = x.copy(); i, j = int(a * SR), min(len(x), int(b * SR)); x[:i] *= np.linspace(0, 1, i); x[-j:] *= np.linspace(1, 0, j) ** 1.5; return x
def env(x, w=.012): n = int(w * SR); return np.sqrt(np.convolve(x ** 2, np.hanning(n) / np.hanning(n).sum(), "same") + 1e-12)
def clear(x, k=1.0, floor=.12):
    """Turns down the hiss of an old tape between the hits, never the hits."""
    e = env(x); r = e / np.percentile(e, 92); g = np.clip(r, floor, 1) ** k; n = int(.01 * SR); return x * np.convolve(g, np.ones(n) / n, "same")
def cut(x, th=.06): m = env(x, .006); h = np.where(m > m.max() * th)[0]; return x[max(0, h[0] - 60):]
def add(*xs):
    y = np.zeros(max(len(x) + int(d * SR) for x, d in xs))
    for x, d in xs: i = int(d * SR); y[i:i + len(x)] += x
    return y
def level(x, rms, peak=-3):
    """Loudness of the loudest quarter, with a soft ceiling. The same measure tools/sounds.py uses."""
    n = int(.05 * SR); m = max(1, len(x) // n); e = np.sqrt((x[:m * n].reshape(m, n) ** 2).mean(1)); x = x * 10 ** (rms / 20) / np.sqrt((np.sort(e)[-max(1, m // 4):] ** 2).mean()); c = 10 ** (peak / 20); o = np.abs(x) > c * .7; x[o] = np.sign(x[o]) * c * (.7 + .3 * np.tanh((np.abs(x[o]) / c - .7) / .3)); return x
unit = lambda x: x / (np.abs(x).max() + 1e-9)
# A white-tailed deer blowing through its nose: the front is as sudden in the woods as it is here.
snort = lambda f, a, t=.62, lo=420: lambda: fade(level(cut(band(load(I(f), a, t), lo, 13000), .12), -12, -1.5), .001, .25)
# A single horse, faster and without its weight, which leaves the small quick hooves of a deer.
run = lambda f, a, t, s=1.42: lambda: fade(level(clear(band(load(U(f), a, t, s), 130, 11000), 1.3), -18, -3), .004, .45)
def hop(seed, n=5):
    """Quick feet through dry leaves: short pieces of real leaves in the two-and-two beat of a hare."""
    r = np.random.default_rng(seed); xs = []; t = 0
    for i in range(n):
        for d, g in ((0, .7), (.055, 1)): q = load(Q(int(r.choice([1, 3, 7, 8, 13]))), .12 + r.uniform(0, .5), .12, 1.12); q = unit(band(q, 260, 12000)); xs.append((fade(q * np.exp(-np.arange(len(q)) / SR / .026), .002, .05) * g * (1 - i / n * .55) * r.uniform(.8, 1), t + d))
        t += .185 + r.uniform(-.015, .02)
    return fade(level(add(*xs, (fade(unit(band(load(Q(7), .2, t + .1), 260, 9000)), .02, t * .8) * .09, 0)), -22, -5), .001, .06)
leaves = lambda p, a, t, s=.9: lambda: fade(level(band(load(p, a, t, s), 140, 11000), -22, -6), .05, .5)
spade = lambda a, t: lambda: fade(level(cut(band(load(U("R08-57"), a, t), 45, 12000)), -20, -4), .003, .2)
soil = lambda a, t, s=.9: fade(band(load(U("R23-18"), a, t, s), 60, 4200), .06, .3)
S = {
 "deer_alarm": [snort("557656.mp3", .74), snort("557656.mp3", 7.2), snort("1243768.m4a", 18.78), snort("1243766.m4a", 15.94)],
 "deer_run": [run("R13-10", 1.83, 2.0), run("R13-10", 4.6, 2.1), run("R13-10", 6.9, 2.0), run("R13-32", 4.1, 2.0, 1.35)],
 "hare_run": [lambda: hop(1), lambda: hop(2, 6), lambda: hop(5, 4)],
 "rustle": [leaves(Q(3), .05, 2.1), leaves(Q(7), .02, 2.1), leaves(U("R22-38"), 14.4, 1.9, 1), leaves(U("R22-38"), 9.45, 1.6, 1)],
 "till": [spade(3.03, .95), spade(5.6, .6), spade(17.52, .85)],
 "plant": [lambda: fade(level(soil(10.42, .75), -24, -8), .02, .2), lambda: fade(level(add((soil(7.55, .5), 0), (soil(10.9, .5) * .8, .38)), -24, -8), .02, .2)],
 "harvest": [lambda: fade(level(add((unit(fade(band(load(Q(11), .02, .8), 200), .02, .35)) * .5, 0), (unit(soil(7.52, .7)), .38), (unit(fade(cut(band(load(U("R08-57"), 7.9, .5), 60, 6000)), .02, .3)) * .5, .5)), -22, -6), .02, .3), lambda: fade(level(add((unit(fade(band(load(Q(14), .1, 1), 200), .02, .4)) * .5, 0), (unit(soil(10.4, .9)), .42), (unit(fade(cut(band(load(U("R08-57"), 12.95, .5), 60, 6000)), .02, .3)) * .5, .6)), -22, -6), .02, .3)],
 "pick_berries": [lambda q=q, a=a, d=d: fade(level(add((unit(cut(band(load(Q(q), .02, .75), 260), .12)) * .6, 0), (unit(fade(cut(band(load(U("R27-14"), a, .3, 1.7), 500), .2), .001, .1)) * .45, d)), -26, -9), .02, .2) for q, a, d in ((12, 9.3, .3), (2, 14.0, .4), (11, 19.8, .36))],
 "butcher": [lambda k=k, a=a: fade(level(add((unit(fade(cut(band(load(K(k), 0, None, .85), 180, 9000)), .015, .15)) * .55, 0), (unit(fade(band(load(U("R10-12"), a, 1.3, .85), 90, 4200), .08, .4)) * .8, .22), (unit(fade(band(load(B(1104), .6, .8, .8), 120, 5000), .08, .3)) * .4, .85)), -24, -7), .01, .3) for k, a in (("knifeSlice", 7.1), ("knifeSlice2", 8.1))],
 "cook": [lambda: fade(level(band(load(L("fries.ogg"), 2.44, 2.9), 160, 14000), -23, -7), .03, 1), lambda: fade(level(band(load(L("fryingpan01.wav"), 13.0, 2.6), 200, 14000), -23, -7), .12, 1)],
 "lark": [lambda a=a, t=t: fade(level(band(load(U("R30-40"), a, t), 900, 12000), -22, -8), .01, .12) for a, t in ((2.62, 2.2), (6.7, 1.45), (10.78, 1.75))]}
if __name__ == "__main__":
    ix = json.loads((OUT / "index.json").read_text())
    for k, fs in S.items():
        if len(sys.argv) > 1 and k not in sys.argv[1:]: continue
        for i, f in enumerate(fs): subprocess.run([FF, "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", "80k" if k == "deer_alarm" else "64k", str(OUT / f"{k}_{i}.mp3")], input=f().astype(np.float32).tobytes(), check=True)
        ix[k] = {"n": len(fs), "loop": False}; print(k, len(fs))
    (OUT / "index.json").write_text(json.dumps(ix))
