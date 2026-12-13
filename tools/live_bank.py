"""Playable parts of Glass Meridian. Run after carrier.py or on the checked-in mix."""
import json
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from carrier import R, assets, drum, env, filt, manifest, out, voice


def instrument(bank, root):
    # Use the same tine, reed and detuned partials as the printed lead.
    def tone(kind, shift=0):
        return voice(kind, root + shift, 10).astype('float64')

    key = tone("key")
    t = np.arange(len(key)) / R
    if bank == "Tine":
        y = .74 * key + .46 * tone("bell") + .32 * tone("lead", -12)
        hit, gain, decay = "clave", .26, .9
    elif bank == "Flare":
        y = .73 * tone("bell") + .45 * tone("air") + .42 * tone("lead")
        hit, gain, decay = "hat", .14, .62
    elif bank == "Bow":
        y = .7 * tone("reed") + .43 * key + .24 * tone("lead")
        hit, gain, decay = "snap", .10, 2.1
    else:
        y = .88 * tone("lead") + .31 * key + .22 * tone("reed", -12)
        hit, gain, decay = "tom", .11, 1.32
    transient = drum(hit)
    y[:len(transient)] += gain * transient
    y = filt(y * np.exp(-t * decay), 123, "highpass")
    y *= env(t, .0017, .145)
    early = np.sqrt(np.mean(y[:int(.18 * R)] ** 2))
    # Match attack loudness across zones without flattening each note's decay.
    y = .89 * np.tanh(y * (.305 / early))
    assert np.isfinite(y).all() and abs(y[-1]) < 1e-6
    return np.rint(y * 32767).astype('<i2')[:, None]


if __name__ == "__main__":
    session = Path("public/session.json")
    data = json.loads(session.read_text())
    for bank in ["Tine", "Flare", "Bow", "Wire"]:
        for root in [50, 57, 64, 71, 78, 85]:
            pcm = instrument(bank, root)
            path = out / f"{bank}{root}.wav"
            wavfile.write(path, R, pcm)
            manifest(path, pcm.astype('f') / 32768, "note", 0, root)
    ids = {a['id'] for a in assets}
    data["assets"] = [a for a in data["assets"] if a["id"] not in ids] + assets
    for tr in data['tracks']:
        if tr['id'] in ("Motif", "Prism"):
            tr['variation'] = "guide"
            tr['gain'] = .49 if tr['id'] == 'Prism' else 1
    for e in data['events']:
        if e['kind'] == 'harmony':
            e['density'] = 8
    session.write_text(json.dumps(data, separators=(',', ':')))
    print(len(data['assets']), 'assets,', sum((Path('public') / a['path']).stat().st_size for a in data['assets']), 'bytes')
