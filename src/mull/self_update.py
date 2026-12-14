"""Update and restart (spec §4, Updates). Mull checks whether `main` on GitHub has a newer commit than the one it was
built from: when it starts, every 6 hours while it runs, and whenever Settings opens. A newer one puts a dot on the
Settings gear; Settings › About then offers **Update and restart**. Nothing updates without that click, and a running
job is never cut off: the update waits for it.

`Release` is the outer edge (GitHub and uv); tests fake it.
"""

import os
import re
import shutil
import subprocess
import sys
import threading
import time
import tomllib
import urllib.request
from collections.abc import Callable
from pathlib import Path
from typing import Protocol

from mull import settings
from mull.events import EventBus

CHECK_SECONDS = 6 * 3600
UNDER_WAY = {"waiting", "updating", "restarting"}
WAIT_SECONDS = 1  # how often an update waiting for work to finish looks again


class Busy(Exception):
    """Something is working that an update would cut off. Its text says what."""


class UpgradeFailed(Exception):
    """The upgrade didn't work. Its text is what uv said (for the details)."""


class Release(Protocol):
    def installed(self) -> str | None:
        """The commit this copy was built from. None: it can't tell (not installed with the install line)."""

    def latest(self) -> str:
        """The latest commit on main. Raises OSError when GitHub can't be reached."""

    def upgrade(self, progress: Callable[[str], None]) -> None:
        """Install the latest version over this one (as the install line does). Raises UpgradeFailed."""


class SelfUpdate:
    def __init__(self, release: Release, events: EventBus, working_on: Callable[[], str | None],
                 restart: Callable[[], None], every: float = CHECK_SECONDS) -> None:
        """`working_on()` says what is working now (None: nothing), in a sentence. `restart()` stops this server and
        starts the new version in its place."""
        self._release, self._events, self._every = release, events, every
        self._working_on, self._restart = working_on, restart
        self._lock = threading.Lock()
        self._stopped = threading.Event()
        self._commit = release.installed()
        self._state = "checking" if self._commit else "unknown"
        self._latest: str | None = None
        self._progress: str | None = None
        self._details: str | None = None
        self._busy: str | None = None

    def view(self) -> dict:
        """What Settings › About shows (see docs/api.md, GET /api/update)."""
        with self._lock:
            return self._view()

    def _view(self) -> dict:
        return {
            "state": self._state,
            "commit": _short(self._commit),
            "latest": _short(self._latest) if self._state == "available" else None,
            "progress": self._progress if self._state == "updating" else None,
            "details": self._details if self._state == "failed" else None,
            "busy": self._busy if self._state in ("waiting", "restarting") else None,
        }

    def start(self) -> None:
        """Check now, then every 6 hours, in the background."""
        def run() -> None:
            while True:
                self.check()
                if self._stopped.wait(self._every):
                    return
        threading.Thread(target=run, name="update-check", daemon=True).start()

    def stop(self) -> None:
        self._stopped.set()

    def check(self) -> dict:
        """Ask GitHub now. Only changes what About shows while no update is under way."""
        if not self._commit:
            return self.view()
        try:
            latest: str | None = self._release.latest()
        except OSError:
            latest = None
        with self._lock:
            self._latest = latest or self._latest
            if self._state in UNDER_WAY or self._state == "failed":  # keep saying how the update is going
                return self._view()
            if latest is None:
                self._state = "check_failed"
            else:
                self._state = "up_to_date" if latest == self._commit else "available"
        return self._changed()

    def update(self, when_done: bool = False) -> dict:
        """Update and restart: upgrade in the background, then restart into the new version. While something is
        working it raises Busy, unless `when_done`: then it waits for that to finish first."""
        busy = self._working_on()
        with self._lock:
            if self._state in UNDER_WAY:
                return self._view()
            if busy and not when_done:
                raise Busy(busy)
            self._state, self._progress, self._busy = ("waiting" if busy else "updating"), None, busy
            threading.Thread(target=self._run, name="update", daemon=True).start()
        return self._changed()

    def _run(self) -> None:
        self._wait_for_work("waiting")
        with self._lock:
            self._state = "updating"
        self._changed()
        if self._upgrade():
            self._wait_for_work("restarting")  # something started meanwhile: the new version is in, restart after it
            self._restart()

    def _wait_for_work(self, state: str) -> None:
        while busy := self._working_on():
            with self._lock:
                changed, self._state, self._busy = (self._state, self._busy) != (state, busy), state, busy
            if changed:
                self._changed()
            time.sleep(WAIT_SECONDS)

    def _upgrade(self) -> bool:
        def progress(text: str) -> None:
            with self._lock:
                self._progress = text
            self._changed()

        try:
            self._release.upgrade(progress)
        except Exception as error:  # this version keeps running; About says why, and offers the install line
            with self._lock:
                self._state, self._details = "failed", (str(error) or type(error).__name__)[-4000:]
            self._changed()
            return False
        with self._lock:
            self._state, self._busy = "restarting", None
        self._changed()
        return True

    def _changed(self) -> dict:
        shown = self.view()
        self._events.publish("update", shown)
        return shown


def _short(commit: str | None) -> str | None:
    return commit[:7] if commit else None


COMMIT_FILE = Path(__file__).parent / "commit.txt"
LATEST_URL = "https://api.github.com/repos/samsun076/Mull/commits/main"
UV_PLACES = (Path.home() / ".local" / "bin" / "uv", Path.home() / ".cargo" / "bin" / "uv", Path("/opt/homebrew/bin/uv"))
URL_SWITCH = "MULL_UPDATE_URL"  # development and testing only: ask this URL for the latest commit instead


class GitHubRelease:
    """The real one. The commit comes from commit.txt, which git fills in when GitHub makes the install line's
    archive (export-subst in .gitattributes); in a checkout it stays unfilled, so a copy run from source can't tell."""

    def installed(self) -> str | None:
        text = COMMIT_FILE.read_text().strip() if COMMIT_FILE.is_file() else ""
        return text if _COMMIT.fullmatch(text) else None

    def latest(self) -> str:
        request = urllib.request.Request(os.environ.get(URL_SWITCH) or LATEST_URL, headers={
            "Accept": "application/vnd.github.sha", "User-Agent": "Mull"})
        with urllib.request.urlopen(request, timeout=10) as response:
            text = response.read(200).decode(errors="replace").strip()
        if not _COMMIT.fullmatch(text):
            raise OSError(f"GitHub answered something that isn't a commit: {text[:80]}")
        return text

    def upgrade(self, progress: Callable[[str], None]) -> None:
        """What the install line does: `uv tool upgrade mull-app --reinstall-package mull-app` (a plain upgrade sees
        nothing new: the version and the source URL stay the same), then `mull make-launcher` for the launcher's icon.
        It upgrades this very install: uv's tool and bin folders come from the running copy's own receipt."""
        if os.environ.get("MULL_FAIL_UPDATE") == "1":  # debug only: the upgrade fails
            raise UpgradeFailed("Forced to fail by MULL_FAIL_UPDATE=1 (debug switch).")
        receipt = Path(sys.prefix) / "uv-receipt.toml"
        try:
            tool = tomllib.loads(receipt.read_text())["tool"]
            mull = next(Path(e["install-path"]) for e in tool["entrypoints"] if e["name"] == "mull")
        except (OSError, KeyError, StopIteration, tomllib.TOMLDecodeError):
            raise UpgradeFailed("This copy of Mull wasn't installed with the install line, so it can't update itself.")
        uv = os.environ.get("UV") or shutil.which("uv") or next(
            (str(p) for p in UV_PLACES if p.is_file()), "uv")
        env = os.environ | {"UV_TOOL_DIR": str(Path(sys.prefix).parent), "UV_TOOL_BIN_DIR": str(mull.parent)}
        progress("Downloading the new version…")
        try:
            run = subprocess.Popen([uv, "tool", "upgrade", "mull-app", "--reinstall-package", "mull-app"], env=env,
                                   stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                   text=True)
        except OSError as error:
            raise UpgradeFailed(f"Couldn't run uv: {error}")
        said: list[str] = []
        for line in run.stdout:
            said.append(line.rstrip())
            if line.startswith(("Prepared", "Uninstalled", "Installed")):
                progress("Installing it…")
        if run.wait() != 0:
            raise UpgradeFailed("\n".join(said[-40:]) or f"uv stopped with code {run.returncode}")
        progress("Updating the Mull launcher…")
        from mull.cli import PORT
        # The launcher passes its settings folder and port to the server. Only other ones (a test install) belong
        # in the launcher, as the install line built it.
        defaults = {"MULL_SETTINGS_DIR": str(settings.DEFAULT_DIR), "MULL_PORT": str(PORT)}
        launcher_env = {key: value for key, value in os.environ.items() if defaults.get(key) != value}
        made = subprocess.run([str(mull), "make-launcher"], env=launcher_env, capture_output=True, text=True)
        if made.returncode != 0:  # the new version is in; only the launcher's icon may be old
            print(f"Couldn't refresh the Mull launcher: {made.stderr.strip()}", file=sys.stderr)


_COMMIT = re.compile(r"[0-9a-f]{40}")
