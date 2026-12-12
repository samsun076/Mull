"""'Just Right' · 90 BPM, 4/4. All sources are oscillators and seeded noise."""

import sys
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

rate = 48000
beat = 2 / 3
short = "--short" in sys.argv
bars = 15 if short else 26
length = int(rate * bars * 4 * beat)
track = np.zeros((length, 2))
keys = np.zeros_like(track)
rng = np.random.default_rng(33)
tau = 2 * np.pi


def time(seconds):
    return np.arange(int(rate * seconds)) / rate


def filt(y, cutoff, kind="low"):
    return sosfilt(butter(2, cutoff, kind, fs=rate, output="sos"), y, axis=0)


def put(b, y, vol, pan=0, bus=track):
    start = round(b * rate * beat)
    stop = min(start + len(y), length)
    if stop <= start:
        return
    # Equal power pan, short cosine tails on every event.
    n = min(len(y) // 2, 750)
    y[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    bus[start:stop] += vol * y[: stop - start, None] * np.sqrt([1 - pan, 1 + pan])


def tone(b, note, gain, pan, kind="keys", duration=1):
    f = 440 * 2 ** ((note - 69) / 12)
    t = time(duration)
    x = tau * f * t
    if kind == "bass":
        y = np.tanh(1.35 * np.sin(x + 0.26 * np.sin(x)) + 0.15 * np.sin(2 * x))
        y *= (1 - np.exp(-t * 125)) * np.exp(-t * 1.55)
        put(b, y, gain)
        return
    if kind == "pad":
        y = (np.sin(x * 0.997) + np.sin(x * 1.003) + 0.28 * np.sin(2 * x)) / 2
        y *= np.sin(np.pi * t / duration) ** 1.5
    else:
        speed = 3.4 if kind == "pluck" else 1.38
        x += 0.22 * np.sin(tau * 2.1 * t)
        y = np.sin(x + 1.2 * np.exp(-t * speed * 4) * np.sin(2.003 * x))
        y += 0.24 * np.sin(x * 2.005) + 0.08 * np.sin(x * 3.99)
        y *= (1 - np.exp(-t * 215)) * np.exp(-t * speed)
    put(b, y, gain, pan, keys)


def dust(b, seconds, volume, pan, cutoff, reverse=False):
    t = time(seconds)
    y = filt(rng.standard_normal(len(t)), cutoff, "high")
    y = filt(y, 12300) * np.exp(-6 * t / seconds)
    put(b, y[::-1] if reverse else y, volume, pan)


def drums(b, bar):
    heavy = (3 if short else 6) <= bar < bars - 2
    kicks = [0, 1.76, 2.55] if bar % 2 else [0, 2.06, 3.52]
    if not heavy:
        kicks = [0, 2.54]
    for i, at in enumerate(kicks):
        t = time(0.48)
        y = np.sin(tau * (49 * t + 2.5 * (1 - np.exp(-56 * t)))) * np.exp(-10 * t)
        put(b + at, y, 0.38 if i == 0 else 0.28)
    for snare in (1.02, 3.02):
        t = time(0.22)
        body = np.sin(tau * (188 * t + 0.32 * (1 - np.exp(-60 * t)))) * np.exp(-31 * t)
        noise = filt(rng.standard_normal(len(t)), [1150, 8200], "band")
        put(b + snare, body * 0.7 + noise * np.exp(-21 * t), 0.145, -0.12)
        dust(b + snare + 0.022, 0.135, 0.09, 0.22, 3400)
    for k in range(8):
        if heavy or k % 2:
            dust(
                b + k * 0.5 + 0.042 * (k % 2),
                0.11 if k % 2 else 0.065,
                rng.uniform(0.042, 0.078),
                -0.35 if k % 2 else 0.28,
                6500,
            )
    if heavy and bar % 2:
        dust(b + 3.78, 0.084, 0.04, 0.48, 5900)


# Dmaj9, C#m7, Bm9, Amaj9, with a second ending on E13.
chords = [
    (38, [54, 57, 61, 64]),
    (37, [52, 56, 59, 64]),
    (35, [50, 54, 57, 61]),
    (33, [52, 56, 59, 61]),
]
for bar in range(bars):
    b = bar * 4
    index = (bar - 2) % 4 if bar >= 2 else bar
    end = bar >= bars - 2
    root, notes = chords[0 if end else index]
    if index == 3 and bar % 8 == 1 and not end:
        root, notes = 40, [50, 56, 61, 66]
    if bar == bars - 1:
        continue
    for i, note in enumerate(notes):
        pan = (-0.6, 0.44, -0.34, 0.53)[i]
        tone(b + 0.023 * i, note, 0.061, pan, duration=3.3)
        tone(b, note + 12, 0.024, -pan, "pad", 4.2)
        if bar >= 2 and not end:
            tone(b + 2.53 + 0.018 * i, note, 0.035, -pan, duration=1.55)
    if not end and bar >= (1 if short else 2):
        drums(b, bar)
        tone(b + 0.06, root, 0.195, 0, "bass", 1.04)
        tone(b + 1.79, root + 12, 0.084, 0, "bass", 0.32)
        tone(b + 2.56, root + 7 if bar % 2 else root, 0.14, 0, "bass", 0.68)
    else:
        tone(b, root, 0.15, 0, "bass", 1.95)
    if bar == 0 or end or (bar >= 6 and bar % 2 == 0):
        motif = [69, 73, 76, 78] if index == 0 or end else [73, 71, 69, 66]
        for at, note in zip([0.03, 0.56, 1.54, 2], motif):
            tone(
                b + at,
                note,
                0.074 if bar == 0 or end else 0.046,
                0.4 * np.sin(at * 3),
                "pluck",
                1.55,
            )
    if bar % 4 == 3 and not end:
        tone(b + 3.53, notes[-1] + 12, 0.044, -0.4, "pluck", 1.5)

for bar in [3, 13] if short else [2, 5, 6, 13, 21, 24]:
    dust(bar * 4 - 1.5, 1, 0.048, 0, 1900, True)
for frame in [220, 510, 865] if short else [521, 565, 995, 1310, 1460, 1525, 1578]:
    tone(frame / 20, 86, 0.054, 0, "pluck", 0.16)
    dust(frame / 20, 0.042, 0.115, 0, 2300)

# Crossed eighth-note echoes and a soft stereo tail
for delay, level in [(0.5, 0.135), (0.75, 0.105), (1.5, 0.065), (2.25, 0.032)]:
    n = int(rate * beat * delay)
    track[n:] += keys[:-n, ::-1] * level
for delay in [0.041, 0.067, 0.091, 0.143, 0.185]:
    n = int(rate * delay)
    track[n:] += keys[:-n, ::-1] * 0.059
track += keys
track = filt(track, 30, "high")
track = np.tanh(1.45 * track)
track[-rate * 2 :] *= np.linspace(1, 0, rate * 2)[:, None]
wavfile.write(Path(sys.argv[1]), rate, track.astype("float32"))
