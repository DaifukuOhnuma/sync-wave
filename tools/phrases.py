"""Collect the current three 640x360 passes and check the gesture stems before encoding."""
from pathlib import Path
import json, subprocess
import numpy as np

root = Path("docs/qa/m1")
report = {"runs": [], "opening": []}
for take in json.loads((root / "gestures.json").read_text()):
    mode = take["mode"]
    rate = take["rate"]
    data = np.fromfile(f"work/{mode}.f32", "<f4").reshape(-1, 4)
    assert len(data) == rate * 15 and np.isfinite(data).all()
    mix, part = data[:, :2], data[:, 2:]
    notes = [t for e in take["events"] for t in e["at"]]
    waits = [(e["at"][0] - e["release"]) * 1000 for e in take["events"]]
    strengths = [float(abs(part[round(t*rate):round((t+.08)*rate)]).max()) for t in notes]
    if mode == "rest":
        assert not part.any() and abs(mix).max() > .01
    else:
        assert len(notes) == 27 and min(strengths) > .02 and max(waits) < 126
    report["opening"].append(dict(
        mode=mode, volleys=take["volleys"], notes=len(notes), masterPeak=float(abs(mix).max()),
        interactivePeak=float(abs(part).max()), minNoteWindowPeak=min(strengths,default=None),
        minWaitMs=round(min(waits,default=0),2), maxWaitMs=round(max(waits,default=0),2)))
for m in ["normal","low","high"]:
    source = Path(f"work/rail-{m}")
    row = json.loads((source / "soak.json").read_text())[0]
    assert row["name"] == m and row["metrics"]["result"] == "clear"
    assert [g["hits"] for g in row["metrics"]["gates"]] == [3, 3, 4, 4, 5]
    report["runs"].append(row)
    for name in (["game","boss"] if m == "normal" else ["game"]):
        dest = "play-boss" if name == "boss" else f"play-{m}"
        subprocess.run(["ffmpeg", "-v","error","-y","-i",str(source/f"{name}-{m}.webm"),
            "-vn","-af","asetpts=N/SR/TB,volume=-1.5dB","-c:a","libmp3lame","-b:a","224k",
            str(root/"listen"/(dest+".mp3"))], check=True)
(root/"phrases.json").write_text(json.dumps(report,indent=2)+"\n")
print(report["opening"])
