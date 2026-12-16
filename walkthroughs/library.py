"""Film the checkout's real app. Replay its previously processed NASA episode in a fresh library."""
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
from mull.line import Step
from mull.server import create_app
from seed import META

TAKE = Path(os.environ["T"])
STEPS = ["audio", "transcript", "speakers", "names", "summary"]
TRANSCRIPT = json.loads((TAKE / "transcript.json").read_text())
SUMMARY = json.loads((TAKE / "summary.json").read_text())


class LocalVideo:
    def metadata(self, video_id):
        time.sleep(1.25)  # hold Checking… for the camera
        return META | {"id": video_id}

    def thumbnail(self, meta):
        return (TAKE / "episode.jpg").read_bytes()


class RecordedStep(Step):
    """Let Mull's queue run, advancing between recorded steps when the camera is ready."""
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
            summary.save_early(job.folder, SUMMARY["worth_it"], None)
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
    cli = root / "fixture"
    cli.write_text(f"#!{sys.executable}\n" + Path("answer.py").read_text())
    shutil.copyfile(TAKE / "reply.json", root / "reply.json")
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
