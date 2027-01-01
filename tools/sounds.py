"""Cuts, levels and encodes the recordings into public/audio. Nothing here is synthesized."""
import subprocess, numpy as np, pathlib, json, sys
from concurrent.futures import ThreadPoolExecutor
FF = r"C:\Program Files\CP3\ffmpeg.exe"; R = pathlib.Path("assets-raw/sounds"); OUT = pathlib.Path("public/audio"); OUT.mkdir(parents=True, exist_ok=True); SR = 44100
B = lambda n: R / "bsb" / f"{n:04d}.mp3"; N = lambda n: R / "nps" / f"{n}.mp3"; O = lambda n: R / "oga" / n
WM = lambda n: R / "oga/x/100-CC0-wood-metal-SFX" / f"{n}.ogg"; SF = lambda n: R / "oga/x/100-CC0-SFX_0" / f"{n}.ogg"; C1 = lambda n: R / "oga/x/80-CC0-creature-SFX_0" / f"{n}.ogg"; C2 = lambda n: R / "oga/x/80-CC0-creature-sfx-2" / f"{n}.ogg"; BR = lambda n: R / "oga/x/sfx_breaking_and_falling" / f"bfh1_{n}.ogg"; MUD = lambda n: R / "oga/x/25-CC0-mud-sfx" / f"mud_{n:02d}.ogg"; SG = lambda n: R / "oga/x/shotgunsounds" / f"{n}.mp3"; MS = lambda n: R / "oga/x/monster_-_starninjas" / f"monster.{n}.ogg"
def load(p, ss=None, t=None, speed=1.0, af=None):
    p = next((q for q in [pathlib.Path(p), *pathlib.Path(p).parent.rglob(pathlib.Path(p).name)] if q.exists()), None)
    if p is None: raise FileNotFoundError
    a = [FF, "-v", "error"] + (["-ss", str(ss)] if ss else []) + (["-t", str(t)] if t else []) + ["-i", str(p)]
    f = ([f"asetrate={int(SR*speed)}"] if speed != 1 else []) + ([af] if af else []); a += ["-ar", str(SR), "-ac", "1"]
    if f: a += ["-af", f"aresample={SR}," + ",".join(f) + f",aresample={SR}"]
    return np.frombuffer(subprocess.run(a + ["-f", "f32le", "-"], capture_output=True, check=True).stdout, np.float32).copy()
def env(x, w=0.01): n = int(SR * w); m = len(x) // n; return np.sqrt((x[:m*n].reshape(m, n) ** 2).mean(1) + 1e-12)
def trim(x, db=-42):
    e = env(x); hot = np.where(e > e.max() * 10 ** (db / 20))[0]
    return x if not len(hot) else x[max(0, hot[0] - 1) * 441: (hot[-1] + 3) * 441]
def fade(x, a=0.004, b=0.05):
    x = x.copy(); i, j = int(a * SR), min(len(x) // 2, int(b * SR)); x[:i] *= np.linspace(0, 1, i); x[-j:] *= np.linspace(1, 0, j); return x
def level(x, rms=None, peak=-3):
    x = x - x.mean()
    if rms is not None: e = env(x, 0.05); loud = np.sqrt((np.sort(e)[-max(1, len(e) // 4):] ** 2).mean()); x = x * (10 ** (rms / 20) / loud)
    else: x = x * (10 ** (peak / 20) / (np.abs(x).max() + 1e-9))
    lim = 10 ** (peak / 20); over = np.abs(x) > lim * 0.7; x[over] = np.sign(x[over]) * (lim * 0.7 + lim * 0.3 * np.tanh((np.abs(x[over]) - lim * 0.7) / (lim * 0.3))); return x
def hits(x, n, pre=0.015, length=0.42, gap=0.28):
    """The n clearest separate impacts in a longer recording."""
    e = env(x, 0.005); k = np.convolve(e, np.ones(4) / 4, "same"); d = np.maximum(0, k[3:] - k[:-3]); out = []; order = np.argsort(-d)
    for i in order:
        t = i * 0.005
        if all(abs(t - u) > gap for u in out) and 0.05 < t < len(x) / SR - length: out.append(t)
        if len(out) >= n * 2: break
    pk = sorted(out, key=lambda t: -np.abs(x[int(t*SR):int((t+0.15)*SR)]).max())[: int(n * 1.5)]; pk = pk[len(pk) - n:] if len(pk) > n else pk
    return [fade(x[int((t - pre) * SR): int((t - pre + length) * SR)], 0.004, 0.12) for t in sorted(pk)]
def loop(x, cross=1.5):
    c = int(cross * SR); x = x.copy(); body = x[:-c]; t = np.linspace(0, np.pi / 2, c); body[:c] = body[:c] * np.sin(t) + x[-c:] * np.cos(t); return body
def mix(*xs): m = max(len(x) for x in xs); y = np.zeros(m); [y.__setitem__(slice(0, len(x)), y[:len(x)] + x) for x in xs]; return y.astype(np.float32)
def pad(x, s): return np.concatenate([np.zeros(int(s * SR), np.float32), x])
def write(name, x, kb): 
    subprocess.run([FF, "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", f"{kb}k", str(OUT / f"{name}.mp3")], input=x.astype(np.float32).tobytes(), check=True)
X = lambda n: R / "new" / f"{n}.mp3"
def bend(x, a, b, c=None):
    """Plays a recording faster or slower along the way: a start, a middle and an end speed."""
    n = len(x); t = np.linspace(0, 1, n); r = np.interp(t, [0, .45, 1], [a, b, c if c else b]); pos = np.cumsum(1 / r); pos = pos / pos[-1] * (n * np.mean(1 / r)); return np.interp(np.arange(int(pos[-1])), pos, x).astype(np.float32)
def far(x, cut=2600, tail=3.4, wet=.55, seed=1):
    """What a kilometre of forest does to a call: the top goes, and echoes come back off the tree line."""
    r = np.random.default_rng(seed); n = int(tail * SR); t = np.arange(n) / SR; ir = r.standard_normal(n) * np.exp(-t * 2.1) * np.clip(t / .05, 0, 1); k = np.exp(-np.linspace(0, 1, 90) * 5); ir = np.convolve(ir, k / k.sum(), "same"); ir /= np.sqrt((ir ** 2).sum()); x = np.concatenate([x, np.zeros(n)]); m = 2 ** int(np.ceil(np.log2(len(x) + n))); w = np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m))[:len(x)]
    for d, g in ((.31, .3), (.52, .2), (.86, .13)): q = int((d + r.uniform(-.04, .04)) * SR); w[q:] += x[:-q] * g
    y = x * (1 - wet * .55) + w * wet; f = np.fft.rfftfreq(len(y), 1 / SR); return np.fft.irfft(np.fft.rfft(y) / np.sqrt(1 + (f / cut) ** 4) * (f > 90), len(y)).astype(np.float32)
one = lambda *ps, peak=-3, **k: lambda: [fade(level(trim(load(p, **k)), peak=peak)) for p in ps]
steps = lambda ps, n, rms=-20, **k: lambda: [level(h, rms=rms, peak=-4) for p in ps for h in hits(load(p, **k), n)]
bed = lambda p, ss, t, rms=-26, **k: lambda: [level(loop(load(p, ss, t, **k)), rms=rms, peak=-6)]
LP = lambda f: f"lowpass=f={f}"
def shake(x, hz, deep, seed):
    t = np.arange(len(x)) / SR; r = np.random.default_rng(seed); return (x * (1 - deep * (.5 + .5 * np.sin(2 * np.pi * hz * t + 1.7 * np.sin(2 * np.pi * .9 * t + r.uniform(0, 6)))))).astype(np.float32)
def at(xs):
    y = np.zeros(max(int(s * SR) + len(x) for s, x in xs), np.float32)
    for s, x in xs: i = int(s * SR); y[i:i + len(x)] += x
    return y
one_ = lambda x: x / (np.abs(x).max() + 1e-9)
def sobs(seed):
    """Crying: a slow moan that shakes, then breath caught in short pulls. All of it is real voices, slowed down."""
    r = np.random.default_rng(seed); xs = []; t = 0
    for k in range(3 + seed % 2):
        v = one_(trim(load(C2(f"human_0{(3, 7, 8, 7)[(seed + k) % 4]}"), speed=r.uniform(.56, .68), af=LP(2400))))[:int(1.5 * SR)]; xs.append((t, fade(shake(v, r.uniform(5.2, 6.6), .72, seed + k), .08, .35) * r.uniform(.6, 1))); t += len(v) / SR + r.uniform(.05, .2)
        for _ in range(int(r.integers(2, 4))): b = one_(trim(load(C2("breath_02"), speed=r.uniform(1.05, 1.3))))[:int(.24 * SR)]; xs.append((t, fade(b, .02, .12) * r.uniform(.22, .4))); t += r.uniform(.24, .36)
        t += r.uniform(.3, .8)
    return fade(level(at(xs), rms=-20, peak=-4), .05, .4)
def wet(seed):
    """Tearing at something: wet pulls and small hard snaps."""
    r = np.random.default_rng(seed + 40); xs = []; t = 0
    for k in range(5): s = one_(trim(load(C2(f"slime_0{1 + (seed * 3 + k) % 7}"), speed=r.uniform(.7, .95))))[:int(.7 * SR)]; xs.append((t, fade(s, .01, .2) * r.uniform(.5, 1))); t += r.uniform(.28, .6)
    for _ in range(3): c = one_(trim(load(WM("wood_misc_02"), speed=1.5)))[:int(.09 * SR)]; xs.append((r.uniform(0, t), fade(c, .001, .05) * .3))
    return fade(level(at(xs), rms=-20, peak=-4), .01, .2)
S = {
 "step_gravel": steps([B(1117), B(3202)], 4), "step_grass": steps([B(137), B(2889)], 4, -23), "step_wood": steps([B(1515), B(1516)], 4), "step_dirt": steps([B(1301)], 1, -26, af=LP(1200)), "step_concrete": steps([B(514), B(1318)], 4),
 "step_water": lambda: [level(h, rms=-22, peak=-5) for h in hits(load(X("bsb_0690")), 7, length=.6, gap=.45)], "lap": lambda: [level(loop(load(X("bsb_0265"), 18, 16, af="lowpass=f=5200"), 2), rms=-26)],
 "step_mud": lambda: [level(fade(trim(load(MUD(i)))[: int(.5*SR)]), rms=-23, peak=-5) for i in (1, 4, 7, 11, 15, 20)],
 "rake_step": lambda: [level(mix(h, load(MUD(i), speed=.7)[: int(.5*SR)] * .5), rms=-19, peak=-3) for i, h in zip((2, 5, 9, 13), hits(load(B(137), speed=.62), 4, length=.55))],
 "twig": steps([B(1299), B(1300)], 3, -20, ), "click": one(SF("switch_01"), SF("switch_02")), "locked": one(WM("lock_open_01"), SF("key_open_01")),
 "door_open": lambda: [fade(level(trim(load(B(i), t=3.2)), peak=-5), .01, .3) for i in (3206, 3207, 3208)], "door_close": one(SF("door_close_01"), SF("door_close_02"), SF("door_close_04")), "door_slow": lambda: [fade(level(trim(load(B(i), t=5, speed=.8)), peak=-5), .02, .5) for i in (3205, 3209)],
 "door_bash": lambda: [fade(level(mix(load(WM(f"wood_slam_0{i}"), speed=.9), load(SF(f"slam_0{j}"), speed=.8) * .7, pad(load(WM(f"wood_hit_0{k}"), speed=.85) * .5, .26)), peak=-2), .002, .15) for i, j, k in ((1, 2, 1), (3, 4, 2), (4, 6, 3))],
 "rake_cry": lambda: [sobs(s) for s in range(4)], "rake_eat": lambda: [wet(s) for s in range(4)],
 "barn_door": lambda: [fade(level(trim(load(B(539), t=5)), peak=-3), .02, .5)], "force": lambda: [level(mix(load(BR("wood_breaking_02")), pad(load(WM("wood_slam_02")), .1)), peak=-2)], "search": one(WM("tools_03"), WM("tools_07"), SF("wooded_box_open"), WM("wood_misc_04"), peak=-8),
 "drop": one(WM("wood_falling_02"), BR("hit_04"), peak=-8), "take": one(WM("tools_02"), WM("keys_03"), SF("tools_02"), peak=-9), "gather_wood": one(WM("wood_falling_01"), WM("wood_falling_04"), WM("wood_misc_02"), peak=-6), "gather_metal": one(WM("metal_falling_01"), WM("metal_sheet_02"), WM("metal_sheet_05"), peak=-7), "gather_fuel": one(BR("metal_hit_02"), peak=-7), "chop": lambda: [fade(level(mix(load(WM(f"wood_hit_0{i}"), speed=v), load(BR(f"wood_hit_0{j}"), speed=.8) * .8), peak=-3), .002, .08) for i, j, v in ((1, 1, .8), (2, 2, .75), (3, 3, .82), (4, 1, .72))], "tree_crack": lambda: [fade(level(mix(load(BR(f"wood_breaking_0{i}"), speed=.62), pad(load(WM(n), speed=.42), .25), pad(load(BR(f"wood_breaking_0{j}"), speed=.5), .9)), peak=-3), .002, .3) for i, j, n in ((1, 3, "wood_cracking_01"), (2, 4, "wood_cracking_02"))], "tree_fall": lambda: [fade(level(mix(load(BR("wood_falling_01"), speed=.45), load(BR("falling_04"), speed=.5) * .9, pad(load(BR("wood_breaking_03"), speed=.6) * .5, .05)), peak=-1.5), .002, .5), fade(level(mix(load(BR("wood_falling_02"), speed=.42), load(BR("falling_06"), speed=.5) * .9, pad(load(BR("wood_breaking_01"), speed=.55) * .5, .08)), peak=-1.5), .002, .5)], "mine": lambda: [fade(level(mix(load(BR("rock_hit_01"), speed=v), load(BR(f"metal_hit_0{i}"), speed=1.15) * .35), peak=-3), .002, .1) for i, v in ((1, 1.0), (3, .92), (4, 1.08))], "rock_break": one(BR("rock_breaking_01"), BR("rock_breaking_02"), BR("rock_breaking_03"), peak=-2), "dig": lambda: [fade(level(mix(load(MUD(a), speed=.8), pad(load(BR(f"rock_falling_0{b}"), speed=.9) * .35, .16)), peak=-6), .004, .12) for a, b in ((3, 1), (7, 2), (12, 5), (18, 7))],
 "hatch": lambda: [level(mix(load(WM("metal_open_01")), pad(load(WM("wood_slam_03")), .5)), peak=-3)], "cloth": lambda: [fade(level(load(B(1104), .5 + i, .9), peak=-9), .05, .3) for i in (0, 1.2, 2.4)], "bandage": lambda: [fade(level(load(B(13), 0, 1.8), peak=-8), .05, .3)], "eat": lambda: [fade(level(load(B(1430), 1, 2.2), peak=-10), .05, .3)],
 "gen_start": lambda: [fade(level(load(B(761), 0, 5), peak=-3), .01, .5)], "gen_fail": lambda: [fade(level(load(B(761), 0, 2.4), peak=-5), .01, .4)], "gen_stop": lambda: [fade(level(load(SF("machine_02")), peak=-8), .01, .4)], "generator": bed(B(967), 3, 12, -20),
 "flare": lambda: [fade(level(load(B(4), 0, 3), peak=-4), .003, .8)], "match": lambda: [fade(level(trim(load(B(1271), 0, 2.2)), peak=-7), .003, .4)], "hammer": lambda: [fade(level(mix(load(WM(f"hammer_0{i}")), pad(load(WM(f"wood_hammer_0{j}")), .34)), peak=-3)) for i, j in ((1, 1), (2, 2), (3, 1))], "hammer_metal": lambda: [fade(level(mix(load(WM(f"metal_hit_0{i}")), pad(load(WM(f"metal_hit_0{j}")), .36)), peak=-4)) for i, j in ((1, 2), (3, 4))], "pry": one(WM("wood_cracking_02"), WM("wood_squeak_01"), peak=-5),
 "trap": one(WM("metal_slam_01"), WM("metal_close_01"), peak=-1), "trap_set": one(WM("metal_spring_01"), peak=-7), "cans": lambda: [level(mix(load(B(a), 0, 1.6), pad(load(B(b), 0, 1.4), .18)), peak=-3) for a, b in ((246, 247), (248, 249))],
 "break_wood": one(*[BR(f"wood_breaking_0{i}") for i in (1, 2, 3, 4)], peak=-1.5), "break_metal": one(BR("metal_falling_01"), BR("metal_falling_03"), WM("metal_falling_02"), peak=-2), "glass": one(*[BR(f"glass_breaking_0{i}") for i in (1, 3, 5)], peak=-2), "glass_tap": one(BR("glass_hit_01"), BR("glass_hit_02"), peak=-6), "hit_wood": one(WM("wood_slam_01"), WM("wood_hit_02"), WM("wood_hit_05"), BR("wood_hit_01"), BR("wood_hit_03"), peak=-2), "hit_metal": one(BR("metal_hit_01"), BR("metal_hit_03"), BR("metal_hit_05"), peak=-3),
 # The far screech is real animals: bull elk at the top of their call, with a barn owl's rasp under it.
 "rake_far": lambda: [fade(level(far(mix(bend(load(N("ElkBugle2"), 1.75, 3.3), .74, .96, .6), pad(bend(load(X("bsb_1400"), 4.55, 2.1), .62, .72, .5), .5) * .5), seed=1), rms=-18, peak=-3), .05, 1.4), fade(level(far(mix(bend(load(X("yell-YELLElkBullandCows20151018T012"), 4.1, 3.1), .7, 1.02, .55), pad(bend(load(X("bsb_1400"), 9.7, 2.1), .55, .68, .48), .7) * .45), seed=2), rms=-18, peak=-3), .05, 1.4), fade(level(far(mix(bend(load(X("nri-ElkBuglingGRSA"), 7.9, 2.6), .86, 1.08, .62), pad(bend(load(X("bsb_1400"), .1, 1.8), .6, .8, .5), .3) * .6), seed=3), rms=-18, peak=-3), .05, 1.4), fade(level(far(mix(bend(load(X("nri-ElkBuglingGRSA"), 12.3, 4.1), .8, .95, .52), pad(bend(load(X("bsb_1400"), 14.5, 2.1), .5, .7, .45), 1.1) * .5), seed=4), rms=-18, peak=-3), .05, 1.4), fade(level(far(mix(bend(load(X("yell-YELLElkBullandCows20151018T012"), 16.7, 2.8), .66, .9, .5), bend(load(N("YELLMJ23200837redfox"), .3, 1.4), .7, .6, .5) * .7), seed=5), rms=-18, peak=-3), .05, 1.4)],
 "rake_roar": lambda: [fade(level(mix(load(O("monster_roar.wav"), 0, 3.4, speed=.82), load(N("ElkBugle2"), 1, 3, speed=.7) * .7), rms=-9, peak=-1)[: int(4.5*SR)], .003, .8), fade(level(mix(load(O("monster-snarl-attack.ogg"), 0, 2.6, speed=.7), load(N("YELLMJ23200837redfox"), 0, 2.4, speed=.62) * .8), rms=-9, peak=-1), .003, .6)],
 "rake_attack": lambda: [fade(level(trim(load(p, speed=s))[: int(1.5*SR)], rms=-9, peak=-1), .003, .3) for p, s in ((C2("attack_02"), .72), (O("monster-snarls_0.ogg"), .8), (C1("roar_02"), .78))], "rake_swipe": lambda: [fade(level(trim(load(MS(i), speed=.8)), peak=-5)) for i in (3, 7)],
 "rake_breath": lambda: [fade(level(trim(load(B(i), 0, 3.4, speed=.72, af=LP(2600))), rms=-23), .2, .6) for i in (1543, 2195)], "rake_sniff": lambda: [fade(level(trim(load(C1("nose"), speed=.75)), peak=-6)), fade(level(load(B(1547), 0, 2.2, speed=.6), rms=-22), .1, .4)], "rake_hurt": lambda: [level(trim(load(C1(n), speed=.68)), rms=-10, peak=-1) for n in ("hurt_02", "scream_01")], "rake_wake": lambda: [fade(level(trim(load(O("silent_beast_growl.mp3"), speed=.75)), rms=-14), .1, .4)],
 "rake_knock": lambda: [level(mix(load(WM("wood_hit_03"), speed=.8), pad(load(WM("wood_hit_06"), speed=.8), .55), pad(load(WM("wood_hit_03"), speed=.76), 1.2)), peak=-2)], "rake_scratch": lambda: [fade(level(mix(load(WM("wood_squeak_02"), speed=.7), pad(load(WM("wood_cracking_03"), speed=.7), .3), pad(load(WM("wood_misc_06"), speed=.6), .6)), rms=-15, peak=-2), .02, .3)],
 "clawed": lambda: [level(mix(load(BR("hit_08")), load(C2("slime_03"))), peak=-1), level(mix(load(BR("hit_02")), load(C2("slime_06"))), peak=-1)], "paper": one(SF("paper_01"), SF("paper_02"), SF("paper_04"), peak=-8), "cash": lambda: [fade(level(load(B(193), 0, 1.6), peak=-7), .01, .4)],
 "wind": bed(B(1450), 5, 32, -27), "leaves": bed(B(904), 5, 26, -29), "insects": bed(B(425), 1, 17, -30), "crickets": bed(B(1052), 1, 16, -31), "rain": bed(B(621), 3, 22, -25), "rain_roof": bed(B(1292), 2, 16, -23), "fire": bed(B(987), 3, 16, -23), "cave": bed(B(2135), 2, 24, -28), "radio": bed(B(312), 0, 9, -22), "house": bed(N("YELLCabinSoundsWind20160912T032"), 2, 20, -30), "birds": bed(B(3085), 5, 24, -31),
 "breath_run": lambda: [level(loop(load(B(1103), 1, 8), .6), rms=-24)], "breath_calm": lambda: [level(loop(load(B(2195), 1, 9), .8), rms=-28)], "heart": lambda: [level(loop(load(B(1929), 0, 7), .4), rms=-18)],
 "thunder": lambda: [fade(level(load(B(i), 0, 9), peak=-2), .05, 1.5) for i in (3113, 3179, 3180)], "owl": lambda: [fade(level(load(B(i), 0, 7), peak=-9), .1, .8) for i in (936, 1403)] + [fade(level(far(load(X("nri-SpottedOwlYOSE"), 0, 5.2), 2600, 2, .3, 12), rms=-24), .05, 1)], "coyote": lambda: [fade(level(load(N("Coyotes"), 8, 12), rms=-24), .8, 2), fade(level(far(load(X("nri-CoyotesChaseGRSA"), 0, 9), 3200, 2, .3, 7), rms=-24), .6, 2)], "wolf": lambda: [fade(level(load(N("YELLWolvesDec252013"), 5, 13), rms=-23), .8, 2), fade(level(far(load(X("nri-WolfDENA"), 0, 8), 2400, 3, .4, 8), rms=-22), .2, 2), fade(level(load(N("YELLWolves20160111T20ms2"), 2, 13), rms=-23), .8, 2), fade(level(far(load(X("nri-WolfDENA"), 0, 8, speed=.88), 1900, 3, .5, 9), rms=-23), .2, 2)], "elk": lambda: [fade(level(load(N("ElkBugle1")), rms=-23), .3, 1), fade(level(load(X("yell-YELLLakeElkRut20160912T15ms"), .8, 11), rms=-26), .6, 2)],
 "loon": lambda: [fade(level(far(load(X("yell-YELLCOLO20160913T18ms"), 0, 11), 3000, 2.5, .3, 10), rms=-24), .5, 2)], "poorwill": lambda: [fade(level(load(X("nri-CommonPoorwillGRBA"), 0, 10), rms=-27), .5, 1.5)], "lake": lambda: [fade(level(load(N("YellowstoneLakeSings"), 4, 13, speed=.8), rms=-26), 2, 4)],
 "forest": bed(N("040201LowerGeyserBasinWindInTreesBinaural01011"), 6, 26, -28), "dread": bed(N("DragonsMouth"), 2, 22, -20, speed=.5, af=LP(170)),
 "deep": lambda: [fade(level(far(load(N("DragonsMouth"), a, 4, speed=.62), 900, 3, .6, 20 + i), rms=-22), .5, 2) for i, a in enumerate((3, 11, 19))], "groan": lambda: [fade(level(far(load(WM(n), speed=.36), 1300, 2.6, .55, 30 + i), rms=-22), .03, 1.5) for i, n in enumerate(("metal_open_01", "metal_sheet_04", "metal_close_01"))],
 "tree_creak": lambda: [fade(level(trim(load(p, speed=v, af=LP(3000))), rms=-24, peak=-8), .05, .5) for p, v in ((WM("wood_squeak_01"), .42), (WM("wood_squeak_02"), .4), (WM("wood_cracking_01"), .5), (O("creaky_door_hinge.wav"), .33))], "tin": lambda: [fade(level(trim(load(WM(n), speed=.8)), peak=-9), .003, .3) for n in ("metal_sheet_01", "metal_sheet_03", "metal_sheet_06")], "slam_far": lambda: [fade(level(far(load(WM(n), speed=.7), 1100, 3, .6, 40 + i), rms=-22), .003, 1) for i, n in enumerate(("wood_slam_01", "wood_slam_04"))], "mice": lambda: [fade(level(load(WM("wood_misc_08"), speed=1.3), peak=-16), .02, .2), fade(level(load(WM("wood_misc_07"), speed=1.4), peak=-16), .02, .2)], "raven": lambda: [fade(level(load(N("RavenBlackSandBasin"), 0, 7), rms=-24), .2, .8)], "squirrel": lambda: [fade(level(load(N("YELLSGYredsquirrel2004320"), 0, 5), rms=-26), .1, .5)], "drip": lambda: [level(h, peak=-8) for h in hits(load(B(1384)), 4, length=.7)], "creak": lambda: [fade(level(load(B(518), i, 1.4), peak=-10), .1, .4) for i in (1, 4, 7)],
}
LOOPS = {"lap", "forest", "dread", "generator", "wind", "leaves", "insects", "crickets", "rain", "rain_roof", "fire", "cave", "radio", "house", "birds", "breath_run", "breath_calm", "heart"}
def go(kv):
    k, f = kv
    try:
        xs = f(); info = []
        for i, x in enumerate(xs): write(f"{k}_{i}", x, 80 if k in LOOPS else 96); info.append((round(len(x) / SR, 2), round(20 * np.log10(np.abs(x).max() + 1e-9), 1), round(20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9), 1)))
        return k, info
    except Exception as e: return k, f"ERR {type(e).__name__} {e}"
# Name sounds on the command line to rebuild only those.
with ThreadPoolExecutor(8) as ex: res = dict(ex.map(go, [kv for kv in S.items() if len(sys.argv) < 2 or kv[0] in sys.argv[1:]]))
for k, v in res.items(): print(k, v if isinstance(v, str) else " ".join(f"{a}s/{b}/{c}" for a, b, c in v))
old = json.loads((OUT / "index.json").read_text()) if len(sys.argv) > 1 else {}
(OUT / "index.json").write_text(json.dumps({**old, **{k: {"n": len(v), "loop": k in LOOPS} for k, v in res.items() if not isinstance(v, str) and v}}))
