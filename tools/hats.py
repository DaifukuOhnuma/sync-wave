"""Compare the two lock instruments at fixed master gain, after hats.mjs."""
import json
from pathlib import Path
import subprocess

import numpy as np
from scipy.signal import butter, sosfilt

from audit import measure

work, evidence = Path("work/hats"), Path("docs/qa/m1")
report = json.loads((work / "actions.json").read_text())
renders = {"lock-before": [], "lock-after": [], "lock-solo": []}
rate = 48000
band = butter(3, [3200, 12000], btype="bandpass", fs=rate, output="sos")


def decibels(y):
    return round(float(10 * np.log10(np.mean(y ** 2))), 2)


for row in report:
    part = row["part"]
    marks = sorted({e["frame"] for e in row["events"] if e["kind"] == "lock"})
    for kit in ["tap", "hat"]:
        x = np.fromfile(work / f"{part}-{kit}.f32", "<f4").reshape(180000, 5)
        assert np.isfinite(x).all() and abs(x).max() < 1
        master, music, ui = x[:, :2], x[:, 2:4], x[:, 4:]
        if kit == "tap":
            old = music
        else:
            assert np.max(abs(old - music)) < 1e-5

        def attacks(y):
            z = sosfilt(band, y, axis=0)
            return np.vstack([z[start:start + 1680] for start in marks])

        row[kit] = dict(lockBandDBFS=decibels(attacks(ui)), musicBandDBFS=decibels(attacks(music)),
                        masterPeakDBFS=round(float(20 * np.log10(abs(master).max())), 2))
        if kit == "hat":
            assert row[kit]["lockBandDBFS"] - row["tap"]["lockBandDBFS"] > 12
            assert all(abs(ui[start:start + 480]).max() > .04 for start in marks)
            renders["lock-solo"].append(np.repeat(ui, 2, axis=1))
        renders["lock-before" if kit == "tap" else "lock-after"].append(master)
    print(part, row["tap"], row["hat"])

for name, chunks in renders.items():
    audio = np.stack(chunks)
    audio[:, -2400:] *= np.linspace(1, 0, 2400)[None, :, None]
    path = evidence / "listen" / (name + ".mp3")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(rate), "-ac", "2",
                    "-i", "-", "-af", "volume=-1.5dB", "-c:a", "libmp3lame", "-b:a", "256k", str(path)],
                   input=audio.astype("<f4").tobytes(), check=True)
    result = measure(path)
    print(name, result)
    assert result["clipped"] == 0 and result["dBTP"] < -1

(evidence / "hats.json").write_text(json.dumps(dict(rate=rate, parts=report), indent=2) + "\n")
