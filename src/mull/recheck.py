"""Re-check all stamps with my taste (ticket 52): Worth it? again, and only Worth it? (the first Summary job), for every
Video whose verdict wasn't made with the current Taste notes, from the Transcript it already has.

One Video at a time, in the background, behind any running work: before each Video it waits until the line has
nothing to do, so a newly pasted link always goes first. The AI is the Default AI named in the confirm, pinned for the
whole run; before each Video (and each try) the notes must still be shared with it. A Pause, an Erase or a switch of
the Default AI stops the run at once (the Video being re-checked keeps its old stamp). Stop finishes the current
Video and leaves the rest. Each new verdict becomes the current Summary's Worth it?, and the Summary it replaces goes
into Older versions, like Rewrite with current notes. Failures keep their old stamp and are counted, for Retry.
"""

import json
import threading
from collections.abc import Callable
from contextlib import nullcontext
from datetime import UTC, datetime
from pathlib import Path

from mull import summary, taste
from mull.chats import AI_NAMES
from mull.events import EventBus
from mull.library import Library, writing
from mull.line import Cancelled, Job, StepFailed, WaitForAI
from mull.steps import NotShared, WriteSummary

WAIT_SECONDS = 1  # while other work runs, look again this often


class CantRecheck(Exception):
    """The run can't start. `str()` says why, in words to show."""


def stale(library: Library, revision: str | None) -> list[str]:
    """The ready Videos with a Summary whose verdict wasn't made with Taste notes revision `revision`, oldest first."""
    found = []
    for folder, episode in library.episodes():
        if episode.get("status") != "ready" or not episode.get("transcript_done"):
            continue
        made = summary.load(folder)
        if isinstance(made, dict) and ((made.get("worth_it") or {}).get("taste") != revision):
            found.append((episode.get("added") or "", episode["id"]))
    return [id for _, id in sorted(found)]


class Recheck:
    """The one Re-check run (none at first). `busy()`: other work is running or waiting in line; `note(id, **changes)`
    saves an Episode change and tells the web app (Line.note); `ai_id()`: the Default AI now; `keep_awake()`: a
    context manager."""

    def __init__(self, library: Callable[[], Library], step: WriteSummary, settings_dir: Path, events: EventBus,
                 busy: Callable[[], bool], note: Callable[..., dict | None], ai_id: Callable[[], str | None],
                 keep_awake: Callable = nullcontext) -> None:
        self._library, self._step, self._settings_dir, self._events = library, step, settings_dir, events
        self._busy, self._note, self._ai_id, self._keep_awake = busy, note, ai_id, keep_awake
        self._lock = threading.Lock()
        self._run: dict = {"state": "idle", "ai": None, "total": 0, "done": 0, "checked": 0, "failed": [],
                           "why": None}
        self._stop = threading.Event()  # Stop: finish the current Video, then stop
        self._cancel = threading.Event()  # stop now: the current Video's job is cut off
        self._wake = threading.Event()
        self._thread: threading.Thread | None = None

    def view(self) -> dict:
        """The run as Settings shows it, and how many Videos a new run would re-check now (`stale`)."""
        revision = taste.view(self._settings_dir, self._ai_id())["revision"]
        with self._lock:
            return {"stale": len(stale(self._library(), revision)), **self._run, "failed": list(self._run["failed"])}

    def running(self) -> bool:
        with self._lock:
            return self._run["state"] in ("running", "stopping")

    def start(self, named: str | None, retry: bool = False) -> dict:
        """Start a run with `named`, the AI named in the confirm, which must still be the Default AI with the notes
        shared. `retry`: only the Videos that couldn't be re-checked last time (still stale). Raises CantRecheck."""
        with self._lock:
            if self._run["state"] in ("running", "stopping"):
                raise CantRecheck("Stamps are already being re-checked.")
            default = self._ai_id()
            if not default:
                raise CantRecheck("No AI is set up.")
            if named != default:
                raise CantRecheck(f"The Default AI is now {_name(default)}. Nothing was sent.")
            now = taste.for_summary(self._settings_dir, default)
            if not now:
                raise CantRecheck(f"Your Taste notes aren't shared with {_name(default)}. Nothing was sent.")
            ids = stale(self._library(), now[1])
            if retry:
                ids = [id for id in ids if id in self._run["failed"]]
            self._run = {"state": "running", "ai": default, "total": len(ids), "done": 0, "checked": 0, "failed": [],
                         "why": None}
            self._stop, self._cancel = threading.Event(), threading.Event()
            self._thread = threading.Thread(target=self._work, args=(ids, default, self._stop, self._cancel),
                                            name="recheck", daemon=True)
            self._thread.start()
        self._publish()
        return self.view()

    def stop(self) -> dict:
        """Stop: the current Video finishes; the rest are left as they are."""
        with self._lock:
            if self._run["state"] == "running":
                self._run["state"] = "stopping"
                self._stop.set()
                self._wake.set()
        self._publish()
        return self.view()

    def check(self) -> None:
        """Something about Taste or the Default AI changed: if the notes are no longer shared with the run's AI, the
        run stops at once and the current Video keeps its old stamp."""
        with self._lock:
            if self._run["state"] not in ("running", "stopping") or self._step.shared(self._run["ai"]):
                return
            self._run["why"] = self._why(self._run["ai"])
            self._cancel.set()
            self._stop.set()
            self._wake.set()
        self._publish()

    def wake(self) -> None:
        """The line's work changed: look again whether the next Video can start."""
        self._wake.set()

    def close(self) -> None:
        self._cancel.set()
        self._stop.set()
        self._wake.set()
        if self._thread:
            self._thread.join(timeout=10)

    def _work(self, ids: list[str], ai: str, stop: threading.Event, cancel: threading.Event) -> None:
        try:
            for id in ids:
                while self._busy() and not stop.is_set():  # new pastes and running work go first
                    self._wake.wait(WAIT_SECONDS)
                    self._wake.clear()
                if stop.is_set():
                    break
                if not self._step.shared(ai):
                    with self._lock:
                        self._run["why"] = self._run["why"] or self._why(ai)
                    break
                outcome = self._one(id, ai, cancel)
                with self._lock:
                    if outcome == "checked":
                        self._run["checked"] += 1
                    elif outcome == "failed":
                        self._run["failed"].append(id)
                    if outcome in ("checked", "failed", "skipped"):  # skipped: gone, or being rewritten
                        self._run["done"] += 1
                    elif isinstance(outcome, dict):  # the AI is signed out or at its limit: the rest wait for later
                        self._run["failed"].append(id)
                        self._run["done"] += 1
                        self._run["why"] = outcome["reason"]
                        break
                    elif outcome == "not_shared":
                        self._run["why"] = self._run["why"] or self._why(ai)
                        break
                    elif outcome == "cut_off":
                        break
                self._publish()
        finally:
            with self._lock:
                stopped = self._run["why"] is not None or (stop.is_set() and self._run["done"] < self._run["total"])
                self._run["state"] = "stopped" if stopped else "done"
            self._publish()

    def _one(self, id: str, ai: str, cancel: threading.Event):
        """Re-check one Video: "checked", "failed", "skipped" (gone or no longer ready), "not_shared", "cut_off" or
        the WaitForAI's wait."""
        found = self._library().find(id)
        if not found or found[1].get("status") != "ready":
            return "skipped"
        folder, episode = found
        before = (summary.load(folder) or {}).get("written")
        job = Job(folder, dict(episode), lambda *_, **__: None, cancel)
        try:
            with self._keep_awake():
                made = self._step.worth_it_again(job, ai)
        except NotShared:
            return "not_shared"
        except Cancelled:
            return "cut_off"
        except WaitForAI as waiting:
            return waiting.wait
        except StepFailed:
            return "failed"
        except (OSError, ValueError, KeyError, TypeError):
            return "failed"
        if cancel.is_set():
            return "cut_off"
        made = made | {"written": datetime.now(UTC).isoformat(timespec="microseconds"), "ai": ai}
        with writing():
            found = self._library().find(id)
            # A Rewrite or a switch to an older version meanwhile wins: this one is counted as not re-checked.
            if not found or found[1].get("status") != "ready" or (summary.load(folder) or {}).get("written") != before:
                return "failed"
            transcript = json.loads((folder / "transcript.json").read_text())
            summary.replace(folder, made, transcript, found[1])
        self._note(id, worth_it=summary.brief(made))  # Home's stamp, live
        return "checked"

    def _why(self, ai: str) -> str:
        """Why the notes aren't shared with `ai` any more: "switched", "erased" or "paused"."""
        default = self._ai_id()
        if default != ai:
            return "switched"
        return "paused" if taste.view(self._settings_dir, default)["notes"].strip() else "erased"

    def _publish(self) -> None:
        self._events.publish("recheck", self.view())


def _name(ai: str) -> str:
    return AI_NAMES.get(ai, ai)
