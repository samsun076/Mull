"""Film the installed branch's real FastAPI app with a tiny, offline Lantern Mile library."""
import json
import os
import secrets
import shutil
import socket
import sys
import time
from contextlib import nullcontext
from datetime import UTC, datetime
from pathlib import Path

import uvicorn

from mull import settings, summary
from mull.library import Library
from mull.line import Step
from mull.server import create_app

TRAIN = "LanternMile"
STEPS = ["audio", "transcript", "speakers", "names", "summary"]
MOMENTS = [
    (0, 1, "Welcome to Lantern Mile. Today we’re following a single train through the valley."),
    (12, 2, "I’m Mara Reed. I brought two recordings from the same afternoon."),
    (84, 1, "At the crossing there’s only one train on the line."),
    (840, 2, "We put one microphone on the valley floor and a second on the ridge."),
    (3120, 2, "We matched the clocks on both recorders before we set out."),
    (5980, 1, "Let’s start with the recording you made down by the river."),
    (6124, 2, "Listen for the gap between the two notes."),
    (6138, 2, "One train, one whistle. The second sound is the echo off the cliff."),
    (6162, 1, "So why can I hear two distinct notes down here?"),
    (6202, 2, "The echo takes a longer path across the valley. That’s the delay."),
    (6250, 1, "What changes when we move the microphone?"),
    (6276, 2, "Now listen from the ridge. The two notes almost overlap."),
    (6301, 1, "That’s the same train at the same time?"),
    (6326, 2, "Yes. All we changed was where we listened."),
    (6378, 1, "Let’s head back to the station."),
    (7320, 2, "You can try the same experiment with a hand clap."),
    (10012, 1, "You’ve been listening to Lantern Mile. See you next week."),
]
TRANSCRIPT = {
    "speakers": [
        dict(id="S1", name="Ari Lane", role="host", confirmed=True),
        dict(id="S2", name="Mara Reed", role="guest", confirmed=True),
    ],
    "lines": [
        dict(speaker=f"S{speaker}", start=start, end=start + min(10, 10020 - start), text=text)
        for start, speaker, text in MOMENTS
    ],
}
WORTH = {
    "verdict": "best_part",
    "reason": "The two recordings tell the story in four minutes.",
    "tldr": ["One train sounds like two on the valley floor.", "On the ridge, the second whistle almost disappears."],
    "for": "Anyone curious about echoes.",
    "best_part": dict(start=6138, end=6378, why="Compare the recordings."),
}
SUMMARY = {
    "written": "2026-12-04T10:00:00+00:00",
    "ai": "claude",
    "worth_it": WORTH,
    "theme": "Where you stand changes what you hear.",
    "key_points": [
        dict(text=text, time=start, speaker_id="S2", quote=text)
        for start, _, text in MOMENTS if start in (840, 3120, 6138, 6276)
    ],
    "topics": [
        dict(start=0, end=6138, title="Two microphones", gist="One in the valley, one high above it."),
        dict(start=6138, end=6378, title="The sound test", gist="Compare the two recordings."),
        dict(start=6378, end=10020, title="Listening for echoes", gist="Try it yourself."),
    ],
    "guests": [dict(speaker_id="S2", name="Mara Reed", bio="Mara records the sounds of the railway.")],
    "mentioned": [],
    "ad_breaks": [],
    "quotes": [
        dict(text=text, time=start, speaker_id="S2")
        for start, _, text in MOMENTS if start in (6138, 6276, 6326)
    ],
    "starters": ["Why record in two places?", "How did Mara sync the microphones?", "Can I try this at home?"],
}


class LocalVideo:
    def metadata(self, video_id):
        if video_id != TRAIN:
            raise ValueError("Only the fictional Video is available")
        time.sleep(1.25)  # hold Checking… for the camera
        return dict(id=TRAIN, title="Why One Train Sounds Like Two", channel="Lantern Mile Podcast",
                    duration=10020, upload_date="20261202")

    def thumbnail(self, meta):
        return Path("cover-0.jpg").read_bytes()


class RecordedStep(Step):
    """Let Mull's queue run, substituting the files that audio, speech and AI would produce."""
    def __init__(self, name, root):
        self.id = name
        self.root = root

    def run(self, job):
        if self.id == "names":
            return
        if self.id == "speakers":
            (job.folder / "transcript.json").write_text(json.dumps(TRANSCRIPT))
            job.episode["transcript_done"] = True
        if self.id == "summary":
            summary.save_early(job.folder, WORTH, None)
            job.episode["worth_it"] = summary.brief(SUMMARY)
            job.progress(None, "Writing the rest of the Summary")
        else:
            job.progress({"audio": 37, "transcript": 64, "speakers": 92}[self.id])

        # Acknowledge the frame before advancing, independent of machine speed.
        while not (self.root / self.id).exists():
            job.stop_if_cancelled()
            time.sleep(0.04)
        if self.id == "summary":
            summary.save(job.folder, SUMMARY, TRANSCRIPT, job.episode)
            summary.forget_early(job.folder)


class OfflineMac:
    keep_awake = staticmethod(nullcontext)

    def free_bytes(self, path):
        return shutil.disk_usage(path).free

    def trash(self, path):
        raise RuntimeError("No Trash access during capture")


class SourceBuild:
    def installed(self):
        return None


def seed(folder):
    library = Library(folder)
    for i, (title, channel, duration, verdict) in enumerate([
        ("A Field Guide to Saturn’s Rings", "Orbit Notes", 7092, "full"),
        ("Building a Synth from Scratch", "Room Tone Weekly", 11688, "tldr"),
    ], 1):
        meta = dict(id=f"FieldGuide{i}", title=title, channel=channel, duration=duration)
        library.add(meta, Path(f"cover-{i}.jpg").read_bytes())
        path, episode = library.find(meta["id"])
        saved = f"2026-12-0{3-i}T10:00:00+00:00"
        episode.update(status="ready", transcript_done=True, steps_done=STEPS, added=saved, ready_at=saved,
                       worth_it=dict(verdict=verdict, tldr=[title], best_at=None))
        library.save(path, episode)


def serve():
    root = Path(os.environ["MULL_SETTINGS_DIR"])
    root.mkdir()
    videos = root.parent / "videos"
    videos.mkdir()
    shared = Path.home() / ".cache" / "pod-convo-test-models"
    shared.mkdir(exist_ok=True, parents=True)
    (root / "models").symlink_to(shared, target_is_directory=True)
    settings.save(root, episode_folder=str(videos), setup_seen=True, models_ready=True, look="dark",
                  default_ai="claude", ytdlp_updated=datetime.now(UTC).isoformat())
    seed(videos)
    cli = root / "fixture"
    cli.write_text(f"#!{sys.executable}\n" + Path("answer.py").read_text())
    cli.chmod(0o700)
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
        app = create_app(token=secrets.token_urlsafe(), port=port, settings_dir=root, mac=OfflineMac(),
                         youtube=LocalVideo(), release=SourceBuild(), claude=str(cli), codex=str(root / "absent"),
                         steps=[RecordedStep(step, root) for step in STEPS])
        config = uvicorn.Config(app, host="127.0.0.1", port=port, access_log=False, log_level="warning")
        # Private hand-off, never log the one-time opening code.
        (root / "open").write_text(f"http://127.0.0.1:{port}/open?code={app.state.codes.new()}")
        uvicorn.Server(config).run(sockets=[listener])


if __name__ == "__main__":
    serve()
