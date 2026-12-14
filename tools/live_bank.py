"""Playable parts of Glass Meridian. Run after carrier.py or on the checked-in mix."""
import json
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from carrier import R, assets, drum, env, filt, manifest, out, voice


def hat(index):
    """Two closed strokes and the loose top cymbal at the end of a sweep."""
    rng = np.random.default_rng(23004 + index)
    t = np.arange(round(R * (.116, .093, .365)[index])) / R
    tau = (.025, .019, .081)[index]

    # Stick contact and the two plates: short modes down into the phone
    # speaker range, then a cloud of slightly split, inharmonic partials.
    def modes(frequencies, decay):
        y = np.zeros_like(t)
        for f in frequencies:
            phase = 2 * np.pi * (t * f * rng.uniform(.988, 1.012) + rng.random())
            y += np.sin(phase) * np.exp(-t / (decay * rng.uniform(.65, 1.25)))
        return y / np.sqrt(len(frequencies))

    tip = modes([2360, 3110, 3910, 4520, 5690, 8110], .006)
    top = modes([4210, 5330, 6170, 7660, 8920, 9560, 11230] * 3, tau * .8)
    lower = modes([3080, 4850, 5790, 6950, 8130, 10200] * 3, tau * .59)
    air = filt(rng.standard_normal(len(t)), [6650, 14200], "bandpass", 3)
    grain = filt(rng.standard_normal(len(t)), [3650, 6300], "bandpass", 3)
    # A second contact a few ms in, much more audible with the pedal up.
    gap = (.0038, .0025, .011)[index]
    rattle = np.maximum(0, t - gap)
    wash = (.87 * air + .48 * grain) * (np.exp(-t / tau) +
            (.34, .19, .68)[index] * (1 - np.exp(-rattle / .002)) * np.exp(-rattle / tau))
    y = .72 * tip + .38 * top + .29 * lower + wash
    y = filt(np.tanh(y * 1.28), [1800, 15700], "bandpass", 4) * env(t, .00045, .019)
    y *= .89 / np.max(np.abs(y))
    return np.rint(y * 32767).astype('<i2')[:, None]


def hull(root):
    """Damped struck vessel. The fundamental settles quickly under the lead key."""
    f = 440 * 2 ** ((root - 69) / 12)
    rng = np.random.default_rng(742 + root)
    t = np.arange(round(.283 * R)) / R
    # A rapid downward pitch bend on the mallet in the first few ms,
    # then a pitched lower body with a pair of slightly split rim modes.
    phase = 2 * np.pi * f * (t + .013 * (1 - np.exp(-t / .006)))
    body = np.sin(phase) * np.exp(-t / .068)
    rim = sum(np.sin(phase * ratio) * np.exp(-t / tau) * level
              for ratio, tau, level in [(2.01, .046, .61), (3.07, .032, .36),
                                        (4.43, .018, .24), (4.51, .019, .19), (7.3, .012, .13)])
    tap = filt(rng.standard_normal(len(t)), [1150, 5600], "bandpass", 2)
    y = np.tanh(1.09 * body + rim + .58 * tap * np.exp(-t / .005))
    y = filt(y, 50, "highpass", 2) * env(t, .0008, .049)
    y *= .86 / np.max(abs(y))
    return np.rint(y * 32767).astype('<i2')[:, None]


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
    for index, name in enumerate(["HatTip", "HatFoot", "HatOpen"]):
        pcm = hat(index)
        path = out / f"{name}.wav"
        wavfile.write(path, R, pcm)
        manifest(path, pcm.astype('f') / 32768, "ui", 0)
    for root in [38, 45, 52, 59]:
        pcm = hull(root)
        path = out / f"Hull{root}.wav"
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
