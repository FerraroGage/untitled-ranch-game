"""Plays the score on recorded instruments (strumstick, harmonica, fiddle, upright piano, cellos, double bass, bowed psaltery, bass drum).
Every note is a real recording from VCSL or VSCO 2 CE, both CC0. Usage: python tools/music.py [piece ...]"""
import subprocess, numpy as np, pathlib, re, sys, json
from concurrent.futures import ProcessPoolExecutor
from scipy.ndimage import map_coordinates
from scipy.signal import fftconvolve, butter, sosfilt
FF = r"C:\Program Files\CP3\ffmpeg.exe"; R = pathlib.Path("assets-raw/music"); OUT = pathlib.Path("public/music"); SR = 44100
N = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']; FLAT = {'Bb': 'A#', 'Eb': 'D#', 'Ab': 'G#', 'Db': 'C#', 'Gb': 'F#'}
def midi(s): m = re.fullmatch(r'([A-G][#b]?)(-?\d)', s); return N.index(FLAT.get(m[1], m[1])) + 12 * (int(m[2]) + 1)
def read(p): return np.frombuffer(subprocess.run([FF, '-v', 'error', '-i', str(p), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(np.float64)
def tune(x, want):
    """Real pitch of a recording near where it should be."""
    k = int(np.argmax(np.abs(x) > np.abs(x).max() * .3)) + 4000; y = x[k:k + SR]; y = y * np.hanning(len(y)); n = 2 ** 19; S = np.abs(np.fft.rfft(y, n)); best = (-1e9, want)
    for m in np.arange(want - .5, want + .501, .02):
        f = 440 * 2 ** ((m - 69) / 12); s = sum(np.log(1e-4 * S.max() + S[int(round(f * h / SR * n))]) for h in range(1, 6)); best = max(best, (s, m))
    return best[1] if abs(best[1] - want) < .45 else want
class Inst:
    """The libraries name octaves one lower than they sound, apart from the fiddle."""
    def __init__(s, name, pick=''):
        s.z = []; s.cache = {}; s.name = name; s.n = 0
        for p in sorted((R / name).iterdir()):
            if pick and not re.search(pick, p.name): continue
            m = re.findall(r'(?:_|^)([A-G]#?)(-?\d)(?=[_.])', p.name)[-1]; s.z.append((midi(m[0] + m[1]) + (0 if name == 'fiddle' else 12), p))
    def note(s, m, attack):
        d, w, p = min((abs(a - m), a, str(b)) for a, b in s.z)
        if p not in s.cache: x = read(p); x -= x.mean(); on = max(0, int(np.argmax(np.abs(x) > np.abs(x).max() * attack)) - 300); t = tune(x, w); x = x[on:]; s.cache[p] = (x / np.sqrt((x[:SR] ** 2).mean() + 1e-12) * .1, t)
        x, t = s.cache[p]; r = 2 ** ((m - t) / 12); return map_coordinates(x, [np.arange(0, len(x) - 2, r)], order=3, mode='nearest')
PLUCK = ('strum', 'piano', 'spic'); PAN = dict(strum=-.3, piano=.22, harp=.1, fiddle=.3, cello=-.15, celtrem=.25, bass=0, spic=.05, vtrem=-.4, psalt=.5, drum=0); WET = dict(strum=.16, piano=.24, harp=.3, fiddle=.34, cello=.3, celtrem=.35, bass=.15, spic=.16, vtrem=.42, psalt=.6, drum=.2)
class Song:
    def __init__(s, bpm, length, seed): s.b = 60 / bpm; s.len = length; n = int((length + 9) * SR); s.dry = np.zeros((2, n)); s.wet = np.zeros((2, n)); s.r = np.random.default_rng(seed); s.i = {}
    def add(s, x, t, name, pan=None):
        i = int(max(0, t) * SR); x = x[:max(0, s.dry.shape[1] - i)]; a = ((PAN[name] if pan is None else pan) + 1) * np.pi / 4
        for c, g in enumerate((np.cos(a), np.sin(a))): s.dry[c, i:i + len(x)] += x * g; s.wet[c, i:i + len(x)] += x * g * WET[name]
    def play(s, name, beat, dur, note, v=1., pan=None, bend=0., rush=0.):
        """One note. Hands are never exactly on time or equally strong."""
        q = 'vl2' if name == 'piano' and v > .8 else 'vl1' if name == 'piano' else ''; I = s.i.setdefault((name, q), Inst(name, q)); m = (midi(note) if isinstance(note, str) else note) + bend; bowed = name not in PLUCK; x = I.note(m, .12 if bowed else .06).copy()
        d = dur * s.b; rel = .5 if bowed else .28 if name != 'piano' else .6; n = int((d + rel) * SR); x = x[:n]
        if bowed: a = int((.1 if d < 1.2 else .28) * SR); a = min(a, len(x) // 3); x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
        k = min(len(x), int(rel * SR)); x[-k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2; s.add(x * v * s.r.uniform(.88, 1.1), beat * s.b + s.r.normal(0, .009) + .05 + rush, name, pan)
    def line(s, name, start, text, v=1., legato=1.04, **k):
        t = start
        for w in text.replace('|', ' ').split(): n, d = w.split(':'); d = float(d); (n != 'r') and s.play(name, t, d * legato, n, v, **k); t += d
        return t
    # The drum is tuned up to D, to sit with the basses.
    def drum(s, beat, kind, v): x = read(R / 'drum' / f'bassdrum_hit_{kind}.wav'); x = map_coordinates(x, [np.arange(0, len(x) - 2, 73.42 / 69.0)], order=3); x = x[max(0, int(np.argmax(np.abs(x) > np.abs(x).max() * .1)) - 100):]; s.add(x / np.abs(x).max() * v * .5, beat * s.b + .05, 'drum')
    def done(s, out, rms, warm=9000, kb=80):
        n = int(2.4 * SR); t = np.arange(n) / SR; mix = np.zeros_like(s.dry); g = np.random.default_rng(5)
        for c in (0, 1): ir = sosfilt(butter(1, [180, 4200], 'band', fs=SR, output='sos'), g.normal(0, 1, n) * np.exp(-t * 2.9)); ir[:int(.018 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum()); mix[c] = s.dry[c] + fftconvolve(s.wet[c], ir)[:mix.shape[1]] * 1.5
        mix = sosfilt(butter(2, 38, 'high', fs=SR, output='sos'), mix); mix = sosfilt(butter(1, warm, fs=SR, output='sos'), mix); m = int((s.len + 6) * SR); mix = mix[:, :m]; k = int(3 * SR); mix[:, -k:] *= np.linspace(1, 0, k) ** 2
        e = np.sqrt((mix[:, :m // 4410 * 4410].reshape(2, -1, 4410) ** 2).mean((0, 2))); loud = np.sqrt((np.sort(e)[-len(e) // 3:] ** 2).mean()); mix *= 10 ** (rms / 20) / loud; mix = np.where(np.abs(mix) > .6, np.sign(mix) * (.6 + .32 * np.tanh((np.abs(mix) - .6) / .32)), mix)
        OUT.mkdir(parents=True, exist_ok=True); subprocess.run([FF, '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kb}k', str(OUT / f'{out}.mp3')], input=mix.T.astype(np.float32).tobytes(), check=True)
        return f'{out} {m / SR:.1f}s peak {20 * np.log10(np.abs(mix).max()):.1f} loud {rms} file {(OUT / f"{out}.mp3").stat().st_size // 1024}K'
CH = {'D': 'D3 A3 D4 F#4 A4', 'G': 'G3 D4 G4 B4 D5', 'A': 'A3 E4 A4 C#5 E5', 'Bm': 'B3 F#4 B4 D5 F#5', 'Em': 'E3 B3 E4 G4 B4', 'C': 'C4 G4 C5 E5 G5', 'Am': 'A3 E4 A4 C5 E5', 'Dm': 'D3 A3 D4 F4 A4', 'Gm': 'G3 D4 G4 Bb4 D5', 'Bb': 'Bb3 F4 Bb4 D5 F5', 'Eb': 'Eb3 Bb3 Eb4 G4 Bb4', 'A5': 'A3 E4 A4 E5 A5', 'Cm': 'C4 G4 C5 Eb5 G5', 'Ab': 'Ab3 Eb4 Ab4 C5 Eb5'}
ROOT = lambda c, o: (c[0] + (c[1] if c[1:2] in ('b', '#') else '')) + str(o)
def pick(s, beat, chord, pat, v):
    n = CH[chord].split()
    for i, k in enumerate(pat):
        if k != '.': s.play('strum', beat + i / 2, 1.6, n[int(k)], v * (1.15 if i == 0 else .8))
A = 'D G D A Bm G D A G D Em A Bm G A D'.split(); A2 = 'Dm Gm Dm A5 Bb Gm Dm A5 Gm Dm Eb A5 Bb Gm A5 Dm'.split()
def fence():
    s = Song(76, 64 * 60 / 76, 1)
    for i, c in enumerate(A):
        pick(s, i * 4, c, '0213' + '4231' if i < 15 else '01234', .75); s.play('bass', i * 4, 3.8, ROOT(c, 2), .34)
        if i >= 4: n = CH[c].split(); s.play('cello', i * 4, 4.1, n[1], .3); s.play('cello', i * 4, 4.1, n[2], .24, pan=.2)
    s.line('harp', 0, 'r:4 | r:4 | F#5:1.5 E5:.5 D5:2 | E5:3 r:1 | D5:1.5 E5:.5 F#5:2 | B4:1.5 D5:.5 E5:1 D5:1 | A4:2 F#5:1 E5:1 | E5:3 r:1', .5)
    s.line('fiddle', 32, 'G4:1 B4:1 D5:2 | A4:3 F#4:1 | G4:1 B4:1 E5:2 | C#5:3 r:1 | D5:1 F#5:1 B4:2 | D5:1.5 B4:.5 G4:2 | A4:2 C#5:2 | D5:4', .5); s.line('piano', 32, 'r:2 B4:1 D5:1 | r:2 A4:1 D5:1 | r:4 | r:2 E5:1 C#5:1 | r:4 | r:2 G5:1 D5:1 | r:4 | F#5:1 D5:1 A4:2', .3)
    return s.done('fence', -21)
def fence_off():
    s = Song(76, 64 * 60 / 76, 2)
    for i, c in enumerate(A2):
        pick(s, i * 4, c, ('0.2.3...' if i % 2 else '0..2....'), .5); s.play('bass', i * 4, 4.2, ROOT(c, 2), .42)
        n = CH[c].split(); s.play('celtrem', i * 4, 4.3, n[1], .15); (i % 4 == 3) and s.play('vtrem', i * 4, 4.4, midi(n[2]) + 1, .1)
    s.line('piano', 0, 'r:4 | r:4 | F5:1.5 E5:.5 D5:2 | E5:3 r:1 | D5:1.5 E5:.5 F5:2 | Bb4:2 r:2 | A4:2 F5:2 | E5:3 r:1', .5, 1.6); s.line('psalt', 32, 'r:2 D5:2 | r:4 | G5:4 | r:4 | r:2 F5:2 | r:4 | Bb5:4 | r:4', .16)
    s.line('piano', 32, 'G4:1 Bb4:1 D5:2 | A4:4 | G4:1 Bb4:1 Eb5:2 | r:4 | D5:1 F5:1 Bb4:2 | r:4 | A4:2 Bb4:2 | D4:4', .42, 1.6)
    return s.done('fence_off', -22)
B = 'G C G D G C G D Em C G D C G Am D Em C D G'.split(); B2 = 'Gm Cm Gm A5 Gm Cm Gm Dm Eb Cm Gm Dm Cm Gm Ab Dm Eb Cm Dm Gm'.split()
def water():
    s = Song(88, 60 * 60 / 88, 3)
    for i, c in enumerate(B):
        n = CH[c].split(); s.play('piano', i * 3, 3.2, ROOT(c, 2 if c[0] in 'GA' else 3), .42); s.play('piano', i * 3 + 1, 2, n[1], .27); s.play('piano', i * 3 + 2, 1.2, n[2], .24)
        if i >= 4: s.play('cello', i * 3, 3.1, n[1], .27); (i % 2 == 0) and s.play('bass', i * 3, 5.8, ROOT(c, 2), .22)
        if i >= 12: pick(s, i * 3, c, '0.2314', .42)
    s.line('piano', 12, 'D5:2 B4:1 | C5:2 E5:1 | D5:3 | A4:3 | B4:2 G4:1 | E4:2 G4:1 | D4:3 | F#4:3', .62, 1.3); s.line('harp', 36, 'E5:2 C5:1 | D5:2 B4:1 | C5:1 B4:1 A4:1 | A4:3 | G4:2 B4:1 | E5:2 D5:1 | F#4:2 A4:1 | G4:3', .44)
    return s.done('water', -21)
def water_off():
    s = Song(88, 60 * 60 / 88, 4)
    for i, c in enumerate(B2):
        n = CH[c].split(); s.play('piano', i * 3, 3.4, ROOT(c, 2), .42); (i % 2 == 0) and s.play('piano', i * 3 + 2, 1.6, n[2], .2); s.play('bass', i * 3, 3.2, ROOT(c, 2), .3)
        if i >= 6: s.play('vtrem', i * 3, 3.3, midi(n[2]), .12); (i % 4 == 2) and s.play('psalt', i * 3 + 1, 2.4, midi(n[4]) + (1 if i % 8 == 6 else 0), .13)
    s.line('piano', 12, 'D5:2 Bb4:1 | C5:2 Eb5:1 | D5:3 | r:3 | Bb4:2 G4:1 | Eb4:3 | D4:3 | r:3 | Eb5:2 C5:1 | D5:3 | C5:1 Bb4:1 Ab4:1 | A4:3 | G4:3 | r:3 | F4:2 Ab4:1 | G4:3', .5, 1.4)
    return s.done('water_off', -22)
def dusk():
    s = Song(54, 40 * 60 / 54, 5)
    for i, c in enumerate('Dm Bb Gm A5 Dm Eb Gm A5 Dm Dm'.split()):
        s.play('piano', i * 4, 4.5, ROOT(c, 2), .4); s.play('bass', i * 4, 4.2, ROOT(c, 2), .26)
        if 2 <= i < 9: n = CH[c].split(); s.play('cello', i * 4, 4.2, n[1], .28); (i > 4) and s.play('cello', i * 4 + 2, 2.4, midi(n[3]), .18, pan=.3)
    s.line('piano', 0, 'r:1 F5:1.5 E5:.5 D5:1 | r:4 | r:1 D5:1 Bb4:1 G4:1 | A4:3 r:1 | r:1 F5:1.5 E5:.5 D5:1 | Eb5:3 r:1 | r:1 D5:1 Bb4:2 | C#5:3 r:1 | r:1 D4:1 F4:1 E4:1 | r:4', .5, 1.7); s.line('fiddle', 16, 'r:2 A4:2 | G4:4 | r:2 Bb4:2 | A4:4 | r:4', .26)
    return s.done('dusk', -22, 7000)
def night():
    s = Song(60, 58, 6)
    for t, n, d, v in [(0, 'D2', 13, .4), (18, 'D2', 11, .36), (24, 'Eb2', 6, .22), (38, 'C2', 7, .4), (45, 'D2', 13, .4)]: s.play('bass', t, min(d, 9), n, v); (d > 9) and s.play('bass', t + 7, d - 6, n, v * .9)
    for t, n, v in [(5, 'A5', .2), (12.5, 'Bb5', .13), (28, 'E5', .2), (31, 'Eb5', .15), (47, 'A5', .16), (52, 'G#5', .14)]: s.play('psalt', t, 5.2, n, v, pan=.6 if t % 2 else -.6, bend=-.12)
    for t, n in [(9, 'D3'), (21, 'F5'), (22.5, 'E5'), (34, 'D3'), (35.2, 'Eb4'), (50, 'F5')]: s.play('piano', t, 6, n, .42)
    for t, n in [(26, 'D4'), (26.5, 'Eb4'), (40, 'C#4'), (40, 'D4')]: s.play('vtrem', t, 6.5, n, .13, pan=-.7 if n == 'D4' else .7)
    return s.done('night', -25, 5200, 64)
def hunt():
    s = Song(132, 64 * 60 / 132, 7)
    for bar in range(16):
        r = midi('D2') if bar % 8 < 6 else midi('Eb2') if bar % 8 == 6 else midi('C#2'); deep = bar >= 8
        for i in range(8):
            if i in (0, 3, 6) or deep or i % 2 == 0: s.play('spic', bar * 4 + i / 2, .5, r + (12 if i in (3, 6) else 0), .95 if i in (0, 3, 6) else .5)
        s.drum(bar * 4, 'f' if bar % 4 == 0 else 'mf1', .8); s.drum(bar * 4 + 1.5, 'mp1', .45); (deep) and s.drum(bar * 4 + 3, 'mf2', .6)
        if bar % 2 == 0: up = bar // 2 % 4; s.play('celtrem', bar * 4, 8.4, midi('D3') + up, .34); s.play('celtrem', bar * 4, 8.4, midi('Eb4') + up, .22, pan=-.4); (deep) and s.play('vtrem', bar * 4, 8.4, midi('A4') + up, .24)
        if bar % 4 == 3: s.play('psalt', bar * 4 + 2, 2.4, 'G#5' if bar % 8 == 3 else 'A5', .24, bend=.2); s.play('psalt', bar * 4 + 2, 2.4, 'A5' if bar % 8 == 3 else 'Bb5', .22, pan=-.5)
    return s.done('hunt', -18, 7500)
def dawn():
    s = Song(72, 20 * 60 / 72, 8); pick(s, 0, 'G', '0213', .55); pick(s, 4, 'A', '0213', .55); pick(s, 8, 'D', '01234', .7)
    for t, c in ((0, 'G'), (4, 'A'), (8, 'D')): n = CH[c].split(); d = 4.1 if t < 8 else 9; s.play('bass', t, d, ROOT(c, 2), .3); s.play('cello', t, min(d, 8), n[1], .32); s.play('cello', t, min(d, 8), n[3], .22, pan=.2)
    s.line('harp', 1, 'D5:1 B4:1 D5:1 | E5:2 C#5:1 E5:1 | F#5:1.5 E5:.5 D5:5', .48); return s.done('dawn', -21)
ALL = dict(fence=fence, fence_off=fence_off, water=water, water_off=water_off, dusk=dusk, night=night, hunt=hunt, dawn=dawn)
def run(n): return ALL[n]()
if __name__ == '__main__':
    with ProcessPoolExecutor(4) as e: print('\n'.join(e.map(run, sys.argv[1:] or ALL)))
