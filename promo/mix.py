"""Place the brisk River read on the locked edit and duck the score per phrase."""

import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.io import wavfile

scratch = Path(sys.argv[1])
rate = 48000
# In/out seconds (inside breaths), output frame at 30 fps. Preserve each phrase's
# native cadence. The 90 BPM score gives 20 frames per beat.
cues = [
    (0, 0.92, 58),  # Meet Mull
    (1.18, 5.13, 120),  # A friend
    (5.21, 8.67, 260),  # Ten minutes
    (8.84, 10.04, 408),  # Mull it over
    (10.15, 11.48, 494),  # Paste
    (11.58, 13.96, 576),  # Mull turns the audio
    (13.96, 15.91, 666),  # with a timestamp
    (16.18, 18.70, 770),  # Summary
    (18.91, 21.40, 883),  # Take the short version
    (21.63, 24.01, 979),  # One click
    (24.66, 25.59, 1096),  # There's the art
    (25.79, 27.10, 1157),  # Something catch your eye?
    (27.51, 28.59, 1206),  # Ask the video
    (28.80, 30.19, 1256),  # Why does temperature matter?
    (30.40, 33.69, 1356),  # You get an answer
    (33.89, 34.98, 1506),  # Keep that answer
    (35.03, 36.34, 1567),  # and the links come with it
    (36.71, 38.19, 1670),  # Mac
    (38.19, 40.05, 1754),  # Claude or Codex
    (40.05, 41.79, 1836),  # free and open source
    (41.92, 43.40, 1945),  # GitHub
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


if "--voice-only" not in sys.argv:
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
music_rate, music = wavfile.read(scratch / "music.wav")
if music_rate != rate or abs(len(speech) / rate - 43.421) > 0.03:
    raise ValueError("Check score sample rate and re-spot cues for this take")
voice = np.zeros(len(music))
duck = np.ones(len(music))
for a, b, frame in cues:
    clip = speech[round(a * rate) : round(b * rate)].copy()
    clip[:480] *= np.linspace(0, 1, 480)
    clip[-480:] *= np.linspace(1, 0, 480)
    start = frame * (rate // 30)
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
