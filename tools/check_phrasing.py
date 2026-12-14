"""Check cue measurements on synthetic signals and the shipped comparison takes."""
import json
from pathlib import Path
import subprocess

import numpy as np

from cues import RATE, audio_data, picture_data

ROOT = Path(__file__).resolve().parents[1] / "docs/qa/m1"


def check_cues():
    t = np.arange(RATE) / RATE
    for frequency, loud, quiet in [(80, "low", "high"), (5400, "high", "low")]:
        tone = .5 * np.sin(2 * np.pi * frequency * t)
        d = audio_data(np.stack([tone, -tone], axis=1))
        assert len(d["mix"]) == 100
        assert abs(np.mean(d[loud][20:]) + 9.03) < .2
        assert max(d[quiet][20:]) < -70
    frames = np.zeros((3, 90, 160), dtype=np.uint8)
    frames[0, :12] = 255
    frames[1:, :, 40:120] = 255
    frames[2, :, :40] = 255
    assert picture_data(frames) == {"light": [0, .5, .75], "center": [0, 1, 0], "sides": [0, 0, .5]}
    print("PASS  anti-phase stereo, low/high isolation, center/sides and HUD exclusion")


def low_band(take):
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-nostdin", "-i",
                                   str(ROOT / "listen" / f"phrase-{take}.mp3"),
                                   "-ac", "2", "-ar", str(RATE), "-f", "f32le", "pipe:1"])
    pcm = np.frombuffer(raw, "<f4").reshape(-1, 2)
    assert len(pcm) == round(16.875 * RATE)
    return np.asarray(audio_data(pcm)["low"])


def energy(db, a, b):
    bins = db[round(a * 100):round(b * 100)]
    return 10 * np.log10(np.mean(10 ** (bins / 10)))


def check_takes():
    first, gate = json.loads((ROOT / "phrasing.json").read_text())
    forward, backward = first["onsets"]
    for notes, slots in [(forward, range(8)), (backward, range(7, -1, -1))]:
        assert [n[2] for n in notes] == list(slots)
    assert np.diff([n[0] for n in forward]).tolist() == [5625] * 3 + [11250] + [5625] * 3
    assert np.diff([n[0] for n in backward]).tolist() == [5625] * 7
    assert len(gate["onsets"][0]) == 3 and gate["events"][-1][1] == gate["events"][-2][1]
    assert len(gate["scheduler"]) == 1 and not first["scheduler"]
    print("PASS  4 + 4, reverse 8, 3 on the core, one rhythmic break")
    a, b = low_band("previous"), low_band("current")
    for begin, end, lower, upper in [(0, 3, -.1, .1), (3.13, 4.34, .2, 2), (9, 10.5, 2, 5),
                                     (14.53, 15, -8, -4), (15, 15.47, -.2, .2)]:
        x, y = energy(a, begin, end), energy(b, begin, end)
        print(f"{begin:5.2f}–{end:5.2f} s   40–180 Hz   {x:.2f} -> {y:.2f} dBFS   {y-x:+.2f} dB")
        assert lower < y - x < upper
    print("PASS  low-band response and downbeat recovery")


if __name__ == "__main__":
    check_cues()
    check_takes()
