"""Pictures of what recordings contain. spec.py OUT files... (each row: 0-6 kHz, up to 30 s)"""
import subprocess, sys, numpy as np
from PIL import Image, ImageDraw
from concurrent.futures import ThreadPoolExecutor
FF = r"C:\Program Files\CP3\ffmpeg.exe"; W, H = 1500, 130
def row(p):
    x = np.frombuffer(subprocess.run([FF, "-v", "error", "-t", "30", "-i", p, "-ar", "16000", "-ac", "1", "-f", "f32le", "-"], capture_output=True).stdout, np.float32); n = 512; k = max(1, (len(x) - n) // 160); f = np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(x, n)[::160] * np.hanning(n), axis=1))[:, :192]; d = 20 * np.log10(f.T[::-1] + 1e-6); d = np.clip((d - d.max() + 65) / 65, 0, 1) * 255; im = Image.new("L", (W, H)); im.paste(Image.fromarray(d.astype(np.uint8)).resize((max(1, int(W * len(x) / 16000 / 30)), H)), (0, 0)); ImageDraw.Draw(im).text((4, 2), p.replace("\\", "/").split("/")[-1] + f"  {len(x)/16000:.1f}s", fill=255); return im
fs = sys.argv[2:]; S = Image.new("L", (W, (H + 3) * len(fs)))
with ThreadPoolExecutor(6) as e: [S.paste(im, (0, i * (H + 3))) for i, im in enumerate(e.map(row, fs))]
S.save(sys.argv[1])
