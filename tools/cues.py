"""Build time-series data from a local gameplay recording, without copying its media."""
import argparse
import json
import math
import subprocess
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfilt

RATE, HOP, FPS = 24000, 240, 25
WIDTH, HEIGHT = 160, 90


def audio_data(pcm):
    """10 ms bins. Preserve the channels for power measurements, including anti-phase material."""
    count = len(pcm) // HOP
    if not count:
        raise ValueError("No complete audio window")

    def rms(x):
        power = (x[:count * HOP].reshape(count, -1) ** 2).mean(axis=1)
        return np.maximum(-96, 10 * np.log10(np.maximum(power, 1e-12))).astype(float).round(1).tolist()

    def band(lo, hi):
        coeff = butter(3, [lo, hi], btype="bandpass", fs=RATE, output="sos")
        return rms(sosfilt(coeff, pcm, axis=0))

    return {"mix": rms(pcm), "low": band(40, 180), "high": band(3200, 10000)}


def picture_data(luma):
    """Measure image changes separately in the central box and side strips. Exclude HUD margins."""
    y = luma[:, 12:-12, :].astype(np.float32)
    diff = np.abs(np.diff(y, axis=0, prepend=y[:1]))
    sides = np.concatenate([diff[:, :, :40], diff[:, :, -40:]], axis=2)

    def fraction(block):
        return (block.mean(axis=(1, 2), dtype=np.float64) / 255).round(5).tolist()

    return {"light": fraction(y), "center": fraction(diff[:, :, 40:120]), "sides": fraction(sides)}


def analyse(path, start, duration):
    if not path.is_file() or not math.isfinite(start) or start < 0 or not 0.1 <= duration <= 120:
        raise ValueError("Use a local recording, nonnegative start and 0.1–120 seconds per pass")
    # ffmpeg preserves stream offsets from the common seek point. Explicitly pad
    # stream starts instead of separately resetting each stream's first PTS.
    cmd = ["ffmpeg", "-v", "error", "-nostdin", "-ss", str(start),
           "-protocol_whitelist", "file,pipe", "-i", str(path.resolve()), "-t", str(duration)]
    audio = subprocess.check_output(cmd + ["-map", "0:a:0", "-af", f"aresample={RATE}:first_pts=0",
                                           "-ac", "2", "-f", "f32le", "pipe:1"])
    video = subprocess.check_output(cmd + ["-map", "0:v:0", "-vf",
                                           f"fps={FPS}:start_time=0,scale={WIDTH}:{HEIGHT}:flags=area",
                                           "-pix_fmt", "gray", "-f", "rawvideo", "pipe:1"])
    samples = np.frombuffer(audio, "<f4").reshape(-1, 2)
    frames = np.frombuffer(video, "u1").reshape(-1, HEIGHT, WIDTH)
    if not len(frames) or not np.isfinite(samples).all():
        raise ValueError("No complete video frame or invalid audio")
    duration = min(len(samples) // HOP * HOP / RATE, len(frames) / FPS)
    return {"version": 1, "start": start, "duration": duration, "fps": FPS, "audioHz": RATE // HOP,
            **audio_data(samples), **picture_data(frames)}


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("clip", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument("--start", type=float, default=0)
    cli.add_argument("--duration", type=float, default=40)
    args = cli.parse_args()
    if args.output.suffix != ".json" or args.output.resolve() == args.clip.resolve():
        cli.error("Provide a separate JSON output file")
    data = analyse(args.clip, args.start, args.duration)
    args.output.write_text(json.dumps(data, separators=(",", ":"), allow_nan=False) + "\n")
    print(f'{data["start"]:.2f}–{data["start"] + data["duration"]:.2f} s, '
          f'{len(data["mix"])} sound windows and {len(data["light"])} frames')


if __name__ == "__main__":
    main()
