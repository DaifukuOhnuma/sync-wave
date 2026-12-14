"""Estimate expansion rhythm in a fixed crop of a local recording. No frames are saved."""
import argparse
import json
from pathlib import Path
import subprocess

import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.signal import correlate, find_peaks, periodogram

from cues import RATE, audio_data


def expansion(data):
    """Fit screen translation, uniform expansion and rotation to each adjacent pair."""
    g = np.minimum(data.astype("f"), 150)
    _, h, w = g.shape
    f = gaussian_filter(g, (0, 1.05, 1.05)) - gaussian_filter(g, (0, 3.15, 3.15))
    y, x = np.ogrid[-h//2:h//2, -w//2:w//2]
    weight = np.exp(-.5 * ((x / (w / 4))**2 + (y / (h / 3.5))**2)).astype("f").reshape(1, -1, 1)
    ix, iy = np.gradient((f[1:] + f[:-1]) * .5, axis=(2, 1))
    b = (f[:-1] - f[1:]).reshape(len(f)-1, -1, 1)
    a = np.stack([ix, iy, (ix*x + iy*y)/50, (ix*y - iy*x)/50], axis=-1)
    a = a.reshape(len(b), -1, 4).astype("f")
    # Downweight flat borders, occlusion and independently moving scenery.
    weights = weight
    for k in range(5):
        at = (a*weights).transpose(0, 2, 1)
        fit = np.linalg.solve(at @ a + np.eye(4, dtype="f")*1e-6, at @ b)
        weights = weight / (1 + ((b - a @ fit) / (8 - k*1.3))**2)
    return fit[:, 2, 0]/50


def measure(path, start, length, box):
    w, h, x, y = box
    cmd = ["ffmpeg", "-v", "error", "-nostdin", "-ss", str(start),
           "-protocol_whitelist", "file,pipe", "-i", str(path.resolve()), "-t", str(length)]
    raw = subprocess.check_output(cmd + ["-an", "-vf", f"crop={w}:{h}:{x}:{y},fps=60",
                                         "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"])
    green = np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3)[..., 1]
    if len(green) < 180:
        raise ValueError("Fewer than three seconds of video")
    # Batches share one frame to keep motion continuous across boundaries.
    curve = np.concatenate([expansion(green[i:i+61]) for i in range(0,len(green)-1,60)])
    hz, power = periodogram(curve, 60, nfft=6000)
    peaks = find_peaks(power, distance=4)[0]
    candidates = [i for i in peaks if .5 < hz[i] <= 5]
    periods = [round(float(1/hz[i]), 3) for i in sorted(candidates, key=lambda i: -power[i])[:3]]
    pcm = subprocess.check_output(cmd + ["-vn", "-ac", "2", "-ar", str(RATE), "-f", "f32le", "pipe:1"])
    db = audio_data(np.frombuffer(pcm, "<f4").reshape(-1, 2))["high"]
    attacks = np.maximum(0, np.diff(db))
    if len(attacks) < 300:
        raise ValueError("Fewer than three seconds of audio")
    attacks -= attacks.mean()
    ac = correlate(attacks, attacks, mode="full")[len(attacks)-1:]
    lags = find_peaks(ac[19:201])[0] + 19
    audio = [round(float(i/100), 2) for i in sorted(lags, key=lambda i: -ac[i])[:3] if ac[i] > 0]
    return dict(start=start, seconds=length, crop=box, frames60=len(green),
                expansionPeriods=periods, highBandLags=audio)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("clip", type=Path)
    cli.add_argument("start", type=float)
    cli.add_argument("seconds", type=float)
    cli.add_argument("crop", type=int, nargs=4, metavar=("W", "H", "X", "Y"))
    args = cli.parse_args()
    w, h, x, y = args.crop
    if not (args.clip.is_file() and 0 <= args.start < 1e6 and 3 <= args.seconds <= 30
            and min(w,h) >= 16 and max(w,h) <= 256 and min(x,y) >= 0
            and all(v % 2 == 0 for v in args.crop)):
        cli.error("Use a local file, a 3–30 s window and an even 16–256 px crop")
    print(json.dumps(measure(args.clip, args.start, args.seconds, args.crop)))
