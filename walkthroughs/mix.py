"""Spot a single George take with its character timing. Duck Just Right and mix only interview speech."""
import json
import os
import subprocess
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

T = Path(os.environ["T"])
RATE = 48000
# From the nasa.gov MP3, not the longer syndicated edition. All three cuts were auditioned.
# (guide, film seconds, source in, source out)
CLIPS = {
    "suits": ("worth-it", 59.1, 1790.32, 1792.9),
    "beds": ("talk-to-it", 24.08, 1969.45, 1975.81),
    "size": ("talk-to-it", 47.62, 197.10, 205.42),
}
SFX = {
    "worth-it": ([10.52, 42.45, 56.43, 64.04], [7.4, 25, 29.6, 44.8, 57.8]),
    "talk-to-it": ([2.87, 23.57, 31.88, 37.92, 41.98, 47.35], [3.05, 15.95, 24.6, 32.65, 40, 48.44]),
}


def mono(path, start=0, duration=None):
    span = ["-t", str(duration)] if duration else []
    data = subprocess.check_output([
        "ffmpeg", "-v", "error", "-ss", str(start), "-i", str(path), *span,
        "-af", "highpass=f=72,acompressor=threshold=0.075:ratio=3:attack=4:release=110:makeup=1.75",
        "-ar", str(RATE), "-ac", "1", "-f", "f32le", "-",
    ])
    return np.frombuffer(data, dtype="<f4").copy()


def db(value):
    return 10 ** (value / 20)


def rms(x):
    return np.sqrt(np.mean(x**2))


def sections(slug, board):
    # Split inside the blank lines, well clear of the neighbouring consonants.
    folder = T / slug
    raw = mono(folder / "speech.mp3")
    alignment = json.loads((folder / "speech.json").read_text())
    text = "".join(alignment["characters"])
    lines = [words.replace("**", "") for _, words, source in board if source == "George"]
    if text != "\n\n".join(lines):
        raise ValueError("Align again. The script changed.")
    edges = [0]
    for i in range(len(text) - 1):
        if text[i:i + 2] == "\n\n":
            edge = (alignment["character_start_times_seconds"][i] + alignment["character_end_times_seconds"][i+1]) / 2
            edges.append(round(edge * RATE))
    clips = iter(np.split(raw, edges[1:]))
    for (at, _, source), (end, _, _) in zip(board, board[1:]):
        if source == "George":
            clip = next(clips)
            slack = end - at - len(clip) / RATE
            if slack < 0.15:
                raise ValueError(f"Re-time George at {at}s")
            lead = 0.04 if slug == "talk-to-it" and at == 0 else min(0.53, slack * 0.45)
            yield at + lead, clip


def sound_effects(slug, bus):
    rng = np.random.default_rng(28)
    clicks, swells = SFX[slug]

    def place(start, x, level, pan=0):
        pos = round(RATE * start)
        signal = x / abs(x).max() * db(level)
        bus[pos:pos + len(x)] += signal[:, None] * np.sqrt([1 - pan, 1 + pan])

    for at in clicks:
        t = np.arange(round(0.072 * RATE)) / RATE
        tap = (0.16 * rng.standard_normal(len(t)) + np.sin(2 * np.pi * (840 * t - 5600 * t**2)))
        place(at, tap * np.exp(-105 * t) * (1 - np.exp(-1800 * t)), -28)
    for at in swells:
        t = np.arange(round(0.58 * RATE)) / RATE
        noise = sosfilt(butter(2, [310, 1850], btype="bandpass", fs=RATE, output="sos"), rng.standard_normal(len(t)))
        place(at - 0.3, noise * np.sin(np.pi * t / .58)**3, -34, 0.15)
    if slug == "talk-to-it":
        for dt, f, pan in [(0.03, 659.255, -0.16), (0.14, 987.767, 0.16)]:
            t = np.arange(RATE) / RATE
            note = np.sin(2 * np.pi * f * t) + 0.11 * np.sin(4.002 * np.pi * f * t)
            place(37.92 + dt, note * np.exp(-6 * t) * (1 - np.exp(-220 * t)), -29, pan)


def master(slug, audio):
    # Measure, then normalise at 48 kHz. Allow headroom for AAC reconstruction.
    path = T / slug / "mix.wav"
    wavfile.write(path, RATE, audio.astype("float32"))
    ff = ["ffmpeg", "-hide_banner", "-nostats", "-y", "-i", str(path), "-af"]
    target = "loudnorm=I=-14:TP=-1.65:LRA=9"
    scan = subprocess.run([*ff, target + ":print_format=json", "-f", "null", "-"], capture_output=True, check=True)
    log = scan.stderr.decode()
    stats = json.loads(log[log.rindex("{"):log.rindex("}") + 1])
    offset = float(stats["target_offset"])
    norm = (f"{target}:measured_I={stats['input_i']}:measured_TP={stats['input_tp']}:measured_LRA={stats['input_lra']}"
            f":measured_thresh={stats['input_thresh']}:offset={offset:.2f}:linear=true")
    subprocess.run([*ff, f"{norm},aresample=48000,atrim=end_sample={len(audio)}",
                    "-v", "error", "-c:a", "aac", "-b:a", "256k", str(T / slug / "master.m4a")], check=True)


def mix(slug, film, music, waves):
    size = RATE * film["duration"]
    # Stretch the score a little to let the final chord fall on the credits.
    bed = np.column_stack([np.interp(np.linspace(0, len(music)-1, size), np.arange(len(music)), ch) for ch in music.T])
    bed *= db(-29) / rms(bed)
    duck = np.ones(size)
    speech = np.zeros(size)

    def place(at, clip, interview=False):
        start = round(at * RATE)
        stop = start + len(clip)
        if stop > size or speech[start:stop].any():
            raise ValueError(f"Dialogue overlaps at {at}")
        n = round(RATE * 0.008)
        clip[:n] *= np.linspace(0, 1, n)
        n = round(RATE * (0.055 if interview else 0.022))
        clip[-n:] *= np.linspace(1, 0, n)
        speech[start:stop] = clip * (db(-19.6) / rms(clip))
        a, b = max(start - 14400, 0), min(stop + 28800, size)
        env = np.interp(np.arange(a, b), [a, start, stop, b], [0, 1, 1, 0])
        depth = 0.87 if interview else 0.61
        duck[a:b] = np.minimum(duck[a:b], 1 - depth * (0.5 - 0.5 * np.cos(np.pi * env)))

    for at, clip in sections(slug, film["captions"]):
        place(at, clip)
    for key, (scene, at, source, end) in CLIPS.items():
        if slug != scene:
            continue
        clip = mono(T / "nasa.mp3", source, end - source)
        place(at, clip, True)
        peaks = np.array([rms(s) for s in np.array_split(clip, 104)])
        waves[key] = dict(at=at, source=source, duration=len(clip)/RATE,
                          peaks=np.round((peaks / peaks.max())**0.68, 3).tolist())
    combined = bed * duck[:, None] + speech[:, None]
    sound_effects(slug, combined)
    master(slug, combined)


if __name__ == "__main__":
    rate, score = wavfile.read(T / "music.wav")
    if rate != RATE:
        raise ValueError("Expected the 48 kHz promo score")
    waves = {}
    for film, timing in json.loads(Path("timing.json").read_text()).items():
        mix(film, timing, score, waves)
    Path("waves.json").write_text(json.dumps(waves))
