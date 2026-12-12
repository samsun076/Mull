"""Conform River take two against the edit, duck score per phrase, master with ffmpeg."""

import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.io import wavfile

scratch = Path(sys.argv[1])
rate = 48000
# Input cut (in pauses), output frame. Re-spot against speech.json for another read.
cues = [
    (0, 58),
    (1.04, 103),
    (6.19, 261),
    (10.7, 399),
    (12.52, 482),
    (14.31, 561),
    (19.97, 755),
    (23.44, 871),
    (26.83, 975),
    (30.31, 1090),
    (31.94, 1154),
    (37.79, 1332),
    (42.56, 1493),
    (46, 1679),
    (48.11, 1756),
    (50.64, 1838),
    (52.98, 1944),
]


def ffmpeg(*args):
    return subprocess.check_output(["ffmpeg", "-y", "-loglevel", "error", *args])


def master(src, dst):
    ffmpeg(
        "-i",
        scratch / src,
        "-af",
        "loudnorm=I=-14:TP=-1.6:LRA=8,aresample=48000,atrim=end_sample=3328000",
        "-c:a",
        "aac",
        "-b:a",
        "256k",
        scratch / dst,
    )


master("music.wav", "instrumental.m4a")
master("short.wav", "short.m4a")
if not (scratch / "speech.mp3").exists():
    sys.exit()

raw = ffmpeg(
    "-i",
    scratch / "speech.mp3",
    "-af",
    "highpass=f=72,acompressor=threshold=0.075:ratio=3:attack=4:release=110:makeup=1.75",
    "-ar",
    str(rate),
    "-ac",
    "1",
    "-f",
    "f32le",
    "-",
)
speech = np.frombuffer(raw, dtype="<f4")
_, music = wavfile.read(scratch / "music.wav")
voice = np.zeros(len(music))
duck = np.ones(len(music))
for (a, frame), (b, _) in zip(cues, cues[1:] + [(56, 0)]):
    clip = speech[round(a * rate) : round(b * rate)].copy()
    clip[:480] *= np.linspace(0, 1, 480)
    clip[-480:] *= np.linspace(1, 0, 480)
    start = frame * 1600
    stop = start + len(clip)
    assert not voice[start:stop].any()
    voice[start:stop] = clip
    before, after = start - 14400, stop + 25920
    env = np.interp(
        np.arange(before, after), [before, start, stop, after], [0, 1, 1, 0]
    )
    duck[before:after] = np.minimum(
        duck[before:after], 1 - 0.68 * (0.5 - 0.5 * np.cos(env * np.pi))
    )
mix = music * duck[:, None] + voice[:, None] * 1.45
wavfile.write(scratch / "mix.wav", rate, mix.astype("float32"))
master("mix.wav", "narrated.m4a")
