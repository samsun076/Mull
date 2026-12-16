"""The local web server: serves the prebuilt web app and the API."""

import json
import os
import secrets
import signal
import threading
import time
from collections.abc import Callable
from contextlib import asynccontextmanager, contextmanager
from importlib.metadata import version as package_version
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, PlainTextResponse, RedirectResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from mull import claude as claude_cli
from mull import codex as codex_cli
from mull import settings
from mull import names, speakers, summary, taste
from mull.recheck import CantRecheck, Recheck
from mull import speech as speech_slot
from mull import sponsorblock as sponsorblock_api
from mull.chats import AI_NAMES, FRESH_AT, IDLE_SECONDS, Chats, Locked, NotAnswer, NotFound
from mull.disk import Disk
from mull.events import EventBus
from mull.idle import Idle
from mull.library import Library, card, writing, youtube_info
from mull.search import Search
from mull.self_update import Busy, GitHubRelease, Release, SelfUpdate
from mull.line import Line, Mac, Step, waits_for_models
from mull.mac import Mac as RealMac
from mull.models import Models
from mull.speech import Engine
from mull.steps import AI, SO_FAR, SUMMARY_SECONDS, FindSpeakers, GetAudio, GuessNames, Labeller, MakeTranscript, WriteSummary
from mull.updates import Updates
from mull.youtube import Refused, YouTube, video_id

STATIC_DIR = Path(__file__).parent / "static"
COOKIE = "mull_token"
LONG_SECONDS = 6 * 3600  # longer than this: ask before adding


class BestModel:
    """The Best Transcript model (4.3 GB), downloaded in the background once it is picked. Its progress goes out
    live as `best_model`; settings.json remembers once it is all here."""

    def __init__(self, settings_dir: Path, events: EventBus, fetch: Callable[[str, Callable[[float], None]], None]):
        self._settings_dir, self._events, self._fetch = settings_dir, events, fetch
        self._lock = threading.Lock()
        self._now: dict | None = None  # {state: downloading | failed, percent, error} while not ready

    def state(self) -> dict:
        with self._lock:
            if self._now:
                return dict(self._now)
        ready = settings.read(self._settings_dir).get("best_model_ready")
        return {"state": "ready" if ready else "missing", "percent": None, "error": None}

    def download(self) -> None:
        """Start it (or try again after a failure). Does nothing while it is downloading or once it is here."""
        with self._lock:
            if (self._now and self._now["state"] == "downloading") or (
                    not self._now and settings.read(self._settings_dir).get("best_model_ready")):
                return
            self._now = {"state": "downloading", "percent": 0, "error": None}
        threading.Thread(target=self._run, name="best-model", daemon=True).start()

    def _set(self, now: dict | None) -> None:
        with self._lock:
            self._now = now
        self._events.publish("best_model", self.state())

    def _run(self) -> None:
        self._events.publish("best_model", self.state())
        try:
            self._fetch("best", lambda percent: self._set(
                {"state": "downloading", "percent": int(percent), "error": None}))
        except Exception as error:  # the network or the disk: show it, with Retry
            self._set({"state": "failed", "percent": None, "error": str(error)[-2000:]})
            return
        settings.save(self._settings_dir, best_model_ready=True)
        self._set(None)


class Codes:
    """One-time opening codes. The opening URL carries one of these, never the lasting token."""

    def __init__(self, seconds: float = 60) -> None:
        self.clock = time.monotonic
        self._seconds = seconds
        self._lock = threading.Lock()
        self._codes: dict[str, float] = {}  # code -> when it stops working

    def new(self, seconds: float | None = None) -> str:
        code = secrets.token_urlsafe(16)
        with self._lock:
            now = self.clock()
            self._codes = {c: end for c, end in self._codes.items() if end > now}
            self._codes[code] = now + (seconds or self._seconds)
        return code

    def use(self, code: str) -> bool:
        """True once per code, before it expires."""
        with self._lock:
            end = self._codes.pop(code, None)
            return end is not None and self.clock() < end


class Question(BaseModel):
    text: str


class Topic(BaseModel):
    title: str
    start: float
    end: float


class NewChat(BaseModel):
    text: str
    ai: str | None = None  # one of GET /api/ais; none: the Default AI
    topic: Topic | None = None  # Ask about this: the Chat is named after it, and the AI gets its time range
    continued_from: str | None = None  # Start fresh Chat: the id of the Chat it goes on from


class Rename(BaseModel):
    name: str


class Keep(BaseModel):
    chat: str  # the Chat's id
    message: int  # the answer's place in the Chat's messages


class SpeakerNames(BaseModel):
    names: dict[str, str | None] = {}  # Speaker id → new name ("" or null: back to "Speaker N")
    # Speaker id → the name the user saw (null: "Speaker N"). Only those still as seen, or renamed, get confirmed.
    seen: dict[str, str | None] | None = None


class SummaryVersion(BaseModel):
    version: str  # an older version, as GET /api/episodes/{id}/summary lists it


class AdBreak(BaseModel):
    start: float  # where the Ad break starts, in seconds, as the Summary gives it


class UpdateWhen(BaseModel):
    when_done: bool = False  # something is working: update once it is done


class StopHow(BaseModel):
    force: bool = False  # Force stop: kill the helper now


class SettingsChange(BaseModel):
    """Any of these; the rest of settings.json is kept."""
    default_ai: str | None = None
    models: dict[str, str] | None = None  # AI id → model id, as GET /api/settings lists them
    transcript_quality: Literal["fast", "best"] | None = None
    look: Literal["system", "light", "dark"] | None = None
    light_style: Literal["mist", "linen"] | None = None


class EpisodeFolder(BaseModel):
    folder: str  # a full path; ~ is allowed


class SummaryPrompt(BaseModel):
    prompt: str


class TasteNotes(BaseModel):
    notes: str
    share: bool = False  # Use these notes: also share them with the Default AI
    ai: str | None = None  # with share: the AI named on screen, which must still be the Default AI


class TasteShare(BaseModel):
    share: bool
    ai: str | None = None  # with share: the AI named on screen, which must still be the Default AI


class TasteRestore(BaseModel):
    at: str


class TasteAnswer(BaseModel):
    """How much was worth it? for one Video: all (All of it), parts (Just parts) or tldr (TL;DR), and why (Add why)."""
    answer: Literal["all", "parts", "tldr"]
    why: str | None = None


class TasteReview(BaseModel):
    ai: str | None = None  # the AI named on screen (Ask Claude), which must still be the Default AI
    videos: list[str]  # the replies picked for review (any removed are left out)


class TasteDecision(BaseModel):
    use: bool  # Use change, or Dismiss


class RecheckStart(BaseModel):
    ai: str | None = None  # the AI named in the confirm, which must still be the Default AI
    retry: bool = False  # only the Videos that couldn't be re-checked last time


class TalkTurn(BaseModel):
    question: str
    answer: str | None = None  # None: skipped


class Talk(BaseModel):
    turns: list[TalkTurn] = []
    review: bool = False  # Review notes: write the draft now
    ai: str | None = None  # the AI named on screen, which must still be the Default AI


class NewEpisode(BaseModel):
    link: str
    long_ok: bool = False  # the user already said "Add anyway" to a long Episode


def create_app(
    token: str,
    port: int,
    settings_dir: Path = settings.DEFAULT_DIR,
    youtube: YouTube | None = None,
    mac: Mac | None = None,
    steps: list[Step] | None = None,
    speech: Callable[[], tuple[Engine, Engine]] | None = None,
    speakers_slot: Callable[[], tuple[Labeller, Labeller]] | None = None,
    claude: str | None = None,
    codex: str | None = None,
    sponsorblock: Callable[[str], list[dict]] | None = None,
    download_model: Callable[[str, Callable[[float], None]], None] | None = None,
    release: Release | None = None,
) -> FastAPI:
    """The app. `youtube`, `mac`, `steps`, `speech` (main and fallback speech-to-text engines), `speakers_slot`
    (main and fallback speaker-label runs), `claude` and `codex` (the user's CLIs) and `sponsorblock` (video id → its segments)
    and `download_model` (Transcript quality, progress(percent) → the speech-to-text model downloaded) and `release`
    (Mull's own: the latest commit on GitHub, and the upgrade) are the outer edges; tests pass fakes.
    `steps=[]` runs no line."""
    youtube = youtube or YouTube()
    mac = mac or RealMac()
    events = EventBus()

    def problems_changed() -> None:
        events.publish("problems", {"problems": all_problems()})

    def all_problems() -> list[dict]:
        return disk.problems() + models.problems() + updates.problems() + ai_problems()

    def ai_problems() -> list[dict]:
        """A banner while Summaries (and Speaker names) wait for an AI to be signed in or set up. A usage limit
        shows only in the Summary tab."""
        found: dict[str, dict] = {}
        for _, episode in library().episodes():
            wait = ai_wait(episode)
            if wait and wait[0] == "signed_out":
                name = AI_NAMES.get(wait[1], wait[1])
                found.setdefault(f"signed_out {wait[1]}", {
                    "id": "ai_signed_out", "ai": wait[1], "message": f"{name} is signed out.",
                    "advice": "Summaries wait until you sign in, then carry on by themselves.", "button": "Sign in",
                    "details": (episode.get("waiting_for_ai") or {}).get("details") or ""})
            elif wait:
                found.setdefault("no_ai", {
                    "id": "no_ai", "ai": None, "message": "No AI is set up.",
                    "advice": "Summaries wait until you set one up, then carry on by themselves.",
                    "button": "Open Settings", "details": (episode.get("waiting_for_ai") or {}).get("details") or ""})
        return list(found.values())

    def ai_wait(episode: dict) -> tuple[str, str | None] | None:
        wait = episode.get("waiting_for_ai") or {}
        if episode["status"] == "waiting_ai" and wait.get("reason") in ("signed_out", "no_ai"):
            return wait["reason"], wait.get("ai")
        return None

    ai_waits: dict[str, tuple | None] = {}  # Episode id → what it waits for, as last seen

    def episode_saved(episode: dict) -> None:
        """The banner changes when an Episode starts or stops waiting for an AI."""
        recheck.wake()  # the line's work changed: a waiting Re-check may go on
        now = ai_wait(episode)
        if ai_waits.get(episode["id"]) != now:
            ai_waits[episode["id"]] = now
            problems_changed()

    updates = Updates(youtube, settings_dir, events, changed=problems_changed)

    def library() -> Library:
        return Library(settings.episode_folder(settings_dir))

    def free_bytes() -> int:
        pretend = os.environ.get("MULL_FREE_GB_FILE")  # debug only: a file holding how many GB are free
        if pretend:
            return int(float(Path(pretend).read_text().strip() or 0) * 1e9)
        return mac.free_bytes(settings.episode_folder(settings_dir))

    disk = Disk(free_bytes, lambda: str(settings.episode_folder(settings_dir)), problems_changed)

    room = settings_dir / "ai-room"
    def given(cli: str) -> Callable[[], str | None]:
        return lambda: cli if os.access(cli, os.X_OK) else None

    find_claude = given(claude) if claude else claude_cli.find
    find_codex = given(codex) if codex else codex_cli.find
    engines = {"claude": claude_cli.Claude(find_claude, room),
               "codex": codex_cli.Codex(find_codex, room, float(os.environ.get("MULL_CODEX_LINGER_SECONDS",
                                                                                codex_cli.LINGER_SECONDS)))}

    def model(ai: str) -> str | None:
        """The Model picked for an AI in Settings (None: Recommended, the AI's own default)."""
        picked = settings.model(settings_dir, ai)
        return None if picked == settings.RECOMMENDED["id"] else picked

    chats = Chats(library, events, room, mac.trash, ais=engines, model=model,
                  idle_seconds=float(os.environ.get("MULL_CHAT_IDLE_SECONDS", IDLE_SECONDS)),
                  fresh_at=float(os.environ.get("MULL_FRESH_AT_PERCENT", FRESH_AT * 100)) / 100)

    def names_changed(id: str) -> None:
        """Speaker names changed (guessed, renamed or merged): tell the web app, rewrite what shows them."""
        with writing():
            found = library().find(id)
            if not found:
                return
            folder, episode = found
            transcript = json.loads((folder / "transcript.json").read_text())
            summary.names_changed(folder, transcript, episode)
        events.publish("speakers", {"episode": id, "speakers": transcript["speakers"]})
        chats.names_changed(id)

    @contextmanager
    def changing(id: str):
        """Hold the Episode write lock (see library.writing) and give the Episode as it is now: (folder, episode)."""
        with writing():
            found = library().find(id)
            if not found:
                raise HTTPException(404, "No such Video")
            yield found

    ai = AI(engines, lambda: ais()[1], model)

    if steps is None:
        get_audio = GetAudio(youtube, updates, mac.online)
        steps = [
            get_audio,
            MakeTranscript(speech or (lambda: speech_slot.engines(settings_dir)), get_audio, lambda: models.ready()),
            FindSpeakers(speakers_slot or (lambda: speakers.engines(settings_dir)), get_audio, lambda: models.ready()),
            GuessNames(ai, names_changed),
            WriteSummary(ai, settings_dir, sponsorblock or sponsorblock_api.segments,
                         float(os.environ.get("MULL_SUMMARY_SECONDS", SUMMARY_SECONDS))),
        ]
    line = Line(library, steps, events, mac, models_ready=lambda: models.ready(), room=disk.room,
                room_seconds=float(os.environ.get("MULL_DISK_CHECK_SECONDS", 60)), saved=episode_saved)

    write_summary = next((step for step in steps if isinstance(step, WriteSummary)), None) or \
        WriteSummary(ai, settings_dir, sponsorblock or sponsorblock_api.segments)
    recheck = Recheck(library, write_summary, settings_dir, events, busy=lambda: processing(), note=line.note,
                      ai_id=ai.id, keep_awake=mac.keep_awake)

    def fetch_model(part: str, progress: Callable[[float], None]) -> None:
        """Download one model part (see models.PARTS, and "best"), resuming."""
        if os.environ.get("MULL_FAIL_MODELS") == "1":  # debug only: every model download fails
            raise OSError("Forced to fail by MULL_FAIL_MODELS=1 (debug switch).")
        if part in speech_slot.MODELS:
            speech_slot.download(settings_dir, part, progress)
        elif part == "helper":
            speakers.helper(settings_dir)
        else:
            speakers.fetch_models(settings_dir, progress)

    fetch = download_model or fetch_model
    best = BestModel(settings_dir, events, fetch)

    def models_changed() -> None:
        line.wake()
        problems_changed()

    models = Models(settings_dir, events, fetch, models_changed,
                    retry_seconds=float(os.environ.get("MULL_MODEL_RETRY_SECONDS", 10)))

    def restart() -> None:
        app.state.restart()

    def working_on() -> str | None:
        """What an update would cut off now, if anything (models downloading carry on after a restart)."""
        if chats.answering():
            return "A Chat is answering."
        if processing():
            return "A Video is being processed."
        if recheck.running():
            return "Stamps are being re-checked."
        return None

    self_update = SelfUpdate(release or GitHubRelease(), events, working_on=working_on, restart=restart)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        self_update.start()
        models.start()  # a fresh install (or one stopped mid-download): download them now, resuming
        saved = settings.read(settings_dir)
        if saved.get("transcript_quality") == "best" and not saved.get("best_model_ready"):
            best.download()  # stopped mid-download: carry on
        summary.fill_briefs(library())  # cards from before Home showed the parts' total (no AI)
        if steps:
            line.start(first=updates.daily)
        yield
        self_update.stop()
        models.stop()
        line.stop()
        recheck.close()
        chats.close()

    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
    codes = app.state.codes = Codes()
    own_hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
    own_origins = {f"http://{host}" for host in own_hosts}

    def refused() -> PlainTextResponse:
        return PlainTextResponse("Refused. Open Mull from its launcher.", status_code=403)

    @app.middleware("http")
    async def guard(request: Request, call_next):
        if request.headers.get("host") not in own_hosts:
            return refused()
        origin = request.headers.get("origin")
        if origin is not None and origin not in own_origins:
            return refused()
        if request.url.path == "/open":
            if not codes.use(request.query_params.get("code", "")):
                return refused()
            response = RedirectResponse("/", status_code=303)
            response.set_cookie(COOKIE, token, httponly=True, samesite="strict")
            return response
        if not secrets.compare_digest(request.cookies.get(COOKIE, ""), token):
            return refused()
        return await call_next(request)

    app.state.events = events
    working = {"in_line", "working", "waiting"}

    def busy() -> bool:
        """Something is working: an Episode being processed, or the models downloading."""
        return models.state()["state"] == "downloading" or processing() or recheck.running()

    def processing() -> bool:
        """An Episode in line, working or waiting (also for a usage limit to lift: it carries on by itself then; not
        for sign-in or an AI, which need a window, nor for the models: still downloading, or failed and needing
        Retry)."""
        def works(episode: dict) -> bool:
            if waits_for_models(episode):
                return False
            return episode["status"] in working or (
                episode["status"] == "waiting_ai" and (episode.get("waiting_for_ai") or {}).get("reason") == "usage_limit")

        return any(works(episode) for _, episode in library().episodes())

    app.state.busy = busy
    app.state.idle = Idle(windows=events.listeners, busy=busy)

    @app.get("/api/events")
    async def event_stream() -> StreamingResponse:
        return StreamingResponse(
            app.state.events.stream(),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache"},
        )

    adding = threading.Lock()  # one add at a time, so the same link never makes two folders

    @app.get("/api/episodes")
    def list_episodes() -> dict:
        return {"episodes": [card(episode) for _, episode in library().episodes()]}

    @app.post("/api/episodes")
    def add_episode(new: NewEpisode) -> JSONResponse:
        try:
            id = video_id(new.link)
            found = library().find(id)
            if found:
                return JSONResponse({"episode": card(found[1]), "already": True})
            meta = youtube.metadata(id)
        except Refused as refusal:
            return JSONResponse({"refused": str(refusal)}, status_code=422)
        seconds = meta.get("duration") or 0
        if seconds > LONG_SECONDS and not new.long_ok:
            question = f"This is {round(seconds / 3600)} h long and will take a while. Add anyway?"
            return JSONResponse({"confirm": question}, status_code=409)
        thumbnail = youtube.thumbnail(meta)
        with adding:
            found = library().find(id)
            if found:
                return JSONResponse({"episode": card(found[1]), "already": True})
            episode = library().add(meta, thumbnail)
        events.publish("episode", card(episode))
        line.wake()
        return JSONResponse({"episode": card(episode)}, status_code=201)

    find_words = Search()

    @app.get("/api/search")
    def search(q: str = "") -> dict:
        """Search (⌘K): Episodes whose title and Show, or Transcript lines, hold every word typed."""
        return {"episodes": find_words(library(), q)}

    @app.get("/api/episodes/{id}")
    def get_episode(id: str) -> dict:
        found = library().find(id)
        if not found:
            raise HTTPException(404, "No such Video")
        return {"episode": card(found[1]), "youtube": youtube_info(found[1])}

    @app.post("/api/episodes/{id}/opened")
    def episode_opened(id: str) -> dict:
        episode = line.opened(id)
        if not episode:
            raise HTTPException(404, "No such Video")
        return {"episode": card(episode)}

    @app.get("/api/episodes/{id}/transcript")
    def transcript(id: str) -> dict:
        found = library().find(id)
        if not found:
            raise HTTPException(404, "No such Video")
        folder, episode = found
        done = bool(episode.get("transcript_done"))  # words + Speakers + clean-up
        made = {"speakers": [], "lines": []}
        for path in (folder / "transcript.json", folder / SO_FAR):  # the finished one, else what's heard so far
            try:
                made = json.loads(path.read_text())
                break
            except (OSError, ValueError):
                continue
        lines = [{key: line[key] for key in ("speaker", "start", "end", "text")} for line in made["lines"]]
        return {"done": done, "speakers": made["speakers"], "lines": lines}

    @app.get("/api/episodes/{id}/summary")
    def get_summary(id: str) -> dict:
        found = library().find(id)
        if not found:
            raise HTTPException(404, "No such Video")
        made = summary.load(found[0])
        if not made:  # Worth it? may be written already, while the rest of the first Summary is
            early = summary.early(found[0], None)
            return {"summary": None, "worth_it": summary.worth_it_shown(early) if early else None, "older": []}
        transcript = json.loads((found[0] / "transcript.json").read_text())
        return {"summary": summary.shown(made, transcript), "worth_it": None, "older": summary.older(found[0])}

    @app.post("/api/episodes/{id}/summary/rewrite")
    def rewrite_summary(id: str) -> dict:
        """Rewrite: Write the Summary runs again, at the end of the line. The current one becomes an older version."""
        if not library().find(id):
            raise HTTPException(404, "No such Video")
        episode = line.again(id, WriteSummary.id)
        if not episode:
            raise HTTPException(409, "The Summary can be rewritten once the Video is ready")
        return {"episode": card(episode)}

    @app.post("/api/episodes/{id}/summary/switch")
    def switch_summary(id: str, given: SummaryVersion) -> dict:
        """Older versions: the one picked becomes the current Summary."""
        with changing(id) as (folder, episode):
            if episode.get("step") == WriteSummary.id and episode.get("status") in ("in_line", "working", "waiting"):
                raise HTTPException(409, "The Summary is being written")  # a failed or waiting Rewrite doesn't block it
            transcript = json.loads((folder / "transcript.json").read_text())
            picked = summary.switch(folder, given.version, transcript, episode)
            if not picked:
                raise HTTPException(404, "No such version")
            shown = {"summary": summary.shown(picked, transcript), "older": summary.older(folder)}
        line.note(id, worth_it=summary.brief(picked))  # Home's verdict stamp
        return shown

    @app.post("/api/episodes/{id}/ad-breaks/not-an-ad")
    def not_an_ad(id: str, given: AdBreak) -> dict:
        """Not an ad: the Ad break turns back into normal talk. Kept in transcript.json, so it sticks across Rewrites."""
        with changing(id) as (folder, episode):
            made = summary.load(folder)
            transcript = json.loads((folder / "transcript.json").read_text())
            ads = summary.ad_breaks(made, transcript) if made else []
            ad = next((ad for ad in ads if abs(ad["start"] - given.start) < 0.5), None)
            if not ad:
                raise HTTPException(404, "No such Ad break")
            transcript = names.change(folder, episode, lambda now: now | {"not_ads": [*summary.not_ads(now), ad]})
            return {"summary": summary.shown(made, transcript), "older": summary.older(folder)}

    @app.post("/api/episodes/{id}/speakers")
    def name_speakers(id: str, given: SpeakerNames) -> dict:
        """Looks right (no names) or a saved Edit: names change, the same name merges, and every name is confirmed."""
        unknown = []

        def rename(transcript: dict) -> dict:
            ids = {speaker["id"] for speaker in transcript["speakers"]}
            unknown.extend(set(given.names) - ids)
            if unknown:
                return None
            if given.seen is None:
                confirm = True
            else:  # a guess that landed after the user looked isn't theirs to confirm
                confirm = {s["id"] for s in transcript["speakers"]
                           if s["id"] in given.names or (s["id"] in given.seen and s["name"] == given.seen[s["id"]])}
            return names.renamed(transcript, given.names, confirm=confirm)

        with changing(id) as (folder, episode):
            if not episode.get("transcript_done"):
                raise HTTPException(409, "Speakers can be named once the Transcript is done.")
            changed = names.change(folder, episode, rename)
        if unknown:
            raise HTTPException(422, "No such Speaker")
        names_changed(id)
        return {"speakers": changed["speakers"]}

    @app.post("/api/episodes/{id}/retry")
    def retry(id: str) -> dict:
        episode = line.retry(id)
        if not episode:
            raise HTTPException(409, "Only a failed Video can be retried")
        return {"episode": card(episode)}

    @app.post("/api/episodes/{id}/cancel")
    def cancel(id: str) -> dict:
        if not library().find(id):
            raise HTTPException(404, "No such Video")
        if not line.cancel(id):
            raise HTTPException(409, "The Transcript is done, so it can't be cancelled")
        return {}

    def chat_call(call: Callable[[], Any]) -> Any:
        try:
            return call()
        except NotFound:
            raise HTTPException(404, "No such Video or Chat")
        except Locked:
            raise HTTPException(409, "Chat opens when the Transcript is done.")
        except NotAnswer:
            raise HTTPException(422, "Only an answer can be kept")

    @app.get("/api/episodes/{id}/chats")
    def list_chats(id: str) -> dict:
        return {"chats": chat_call(lambda: chats.all(id))}

    def ais() -> tuple[list[dict], str | None]:
        """The AIs set up for Chats, and the Default AI among them (None: none set up)."""
        found = [{"id": id, "name": settings.AIS[id]} for id, engine in engines.items() if engine.installed()]
        ids = [a["id"] for a in found]
        chosen = settings.read(settings_dir).get("default_ai")
        return found, chosen if chosen in ids else next(iter(ids), None)

    @app.get("/api/ais")
    def list_ais() -> dict:
        found, default = ais()
        return {"ais": found, "default": default}

    def settings_view() -> dict:
        saved = settings.read(settings_dir)
        found, default = ais()
        set_up = {a["id"] for a in found}
        folder = settings.episode_folder(settings_dir)
        return {
            "default_ai": default,
            "ais": [{"id": id, "name": name, "set_up": id in set_up, "models": settings.models(id),
                     "model": settings.model(settings_dir, id)} for id, name in settings.AIS.items()],
            "transcript_quality": saved.get("transcript_quality") if saved.get("transcript_quality") in
            settings.QUALITIES else "fast",
            "look": settings.look(settings_dir),
            "light_style": settings.light_style(settings_dir),
            "best_model": best.state(),
            "models_download": models.state(),
            "episode_folder": str(folder),
            "episodes": len(Library(folder).episodes()),
            "version": package_version("mull-app"),
            "move_problem": saved.get("move_problem"),  # Mull couldn't move Pod_Convo's folders (migrate.py)
        }

    @app.get("/api/settings")
    def get_settings() -> dict:
        return settings_view()

    @app.patch("/api/settings")
    def change_settings(change: SettingsChange) -> dict:
        changes = change.model_dump(exclude_none=True)
        if "default_ai" in changes and changes["default_ai"] not in [a["id"] for a in ais()[0]]:
            raise HTTPException(422, "That AI isn't set up")
        if "models" in changes:
            for ai_id, model in changes["models"].items():
                if not any(m["id"] == model for m in settings.models(ai_id)):
                    raise HTTPException(422, "No such model")
            changes["models"] = (settings.read(settings_dir).get("models") or {}) | changes["models"]
        settings.save(settings_dir, **changes)
        recheck.check()  # a new Default AI stops a Re-check run at once
        if changes.get("transcript_quality") == "best":
            best.download()  # 4.3 GB: fetched now, so the next Episode doesn't wait for it
        return settings_view()

    @app.post("/api/settings/episode-folder")
    def move_episode_folder(given: EpisodeFolder) -> dict:
        """Move every Episode to a new Episode folder, then use it. Not while an Episode is being processed."""
        to = Path(given.folder.strip()).expanduser()
        if not to.is_absolute():
            raise HTTPException(422, "Give the folder's full path, like ~/Podcasts.")
        if to.exists() and not to.is_dir():
            raise HTTPException(422, "That's a file, not a folder.")
        old = library()
        originals: list[Path] = []
        # Nothing starts, no Episode is added and nothing is written into an Episode folder while the Episodes move.
        with adding, line.held() as still, writing():
            # one waiting for the models isn't being processed: it starts (wherever it is) once they are there
            if not still or any(episode["status"] in working and not waits_for_models(episode)
                                for _, episode in old.episodes()):
                raise HTTPException(409, "A Video is being processed. Move the folder once it's done.")
            if to.resolve() != old.root.resolve():
                try:
                    originals = old.move(to)
                except OSError as error:
                    raise HTTPException(500, f"Couldn't move the Videos: {error.strerror or error}. "
                                             "Nothing was deleted.")
                settings.save(settings_dir, episode_folder=str(to))  # in use from here on; then the old copies go
        left = Library.remove_originals(originals)
        return settings_view() | {"left_behind": [str(folder) for folder in left]}

    @app.post("/api/log-folder")
    def open_log_folder() -> dict:
        """Settings › Open log folder: Finder, with the server's log picked (it lives in the settings folder)."""
        mac.show_in_finder(settings_dir / "server.log")
        return {}

    # How Quit Mull stops the server. `mull` sets its own (a clean uvicorn stop); this is the fallback.
    app.state.quit = lambda: os.kill(os.getpid(), signal.SIGTERM)

    # How Update and restart restarts. `mull` sets its own (it starts again in place); this fallback only stops.
    app.state.restart = lambda: app.state.quit()

    @app.post("/api/quit")
    def quit_app() -> dict:
        """Settings › Quit Mull. Open windows then show "Mull stopped." """
        app.state.quit()
        return {}

    @app.get("/api/settings/summary-prompt")
    def get_summary_prompt() -> dict:
        return summary.prompt(settings_dir)

    @app.put("/api/settings/summary-prompt")
    def put_summary_prompt(given: SummaryPrompt) -> dict:
        return summary.save_prompt(settings_dir, given.prompt)

    @app.delete("/api/settings/summary-prompt")
    def reset_summary_prompt() -> dict:
        return summary.save_prompt(settings_dir, "")

    def taste_view() -> dict:
        recheck.check()  # a Pause, an Erase or a new Default AI stops a Re-check run at once
        return taste.view(settings_dir, ais()[1]) | {"old_prompt": taste.old_prompt(summary.prompt(settings_dir))}

    @app.get("/api/taste")
    def get_taste() -> dict:
        return taste_view()

    def agreed_ai(share: bool, named: str | None) -> str | None:
        """The AI the user agreed to share the notes with: the one named on screen, only if it is still the Default AI
        (the screen may be behind a switch). None: not sharing. 409 otherwise, and nothing changes."""
        if not share:
            return None
        default = ais()[1]
        if not default:
            raise HTTPException(409, "No AI is set up")
        if named != default:
            raise HTTPException(409, f"The Default AI is now {settings.AIS.get(default, default)}. Nothing was shared.")
        return default

    @app.put("/api/taste/notes")
    def put_taste_notes(given: TasteNotes) -> dict:
        taste.save_notes(settings_dir, given.notes, share_with=agreed_ai(given.share, given.ai))
        return taste_view()

    @app.patch("/api/taste")
    def share_taste(given: TasteShare) -> dict:
        """Share the notes with the AI named on screen (if it is still the Default AI), or Pause."""
        taste.share(settings_dir, agreed_ai(given.share, given.ai))
        return taste_view()

    @app.post("/api/taste/restore")
    def restore_taste(given: TasteRestore) -> dict:
        if not taste.restore(settings_dir, given.at):
            raise HTTPException(404, "No such version")
        return taste_view()

    @app.delete("/api/taste")
    def erase_taste() -> dict:
        taste.erase(settings_dir)
        return taste_view()

    @app.get("/api/taste/recheck")
    def get_recheck() -> dict:
        return recheck.view()

    @app.post("/api/taste/recheck")
    def start_recheck(given: RecheckStart) -> dict:
        """Re-check all stamps with my taste: Worth it? again for every Video whose verdict wasn't made with the
        current notes, with the AI named in the confirm (409 unless it is still the Default AI, sharing the notes)."""
        try:
            return recheck.start(given.ai, given.retry)
        except CantRecheck as refused:
            raise HTTPException(409, str(refused))

    @app.post("/api/taste/recheck/stop")
    def stop_recheck() -> dict:
        return recheck.stop()

    @app.post("/api/taste/talk")
    def taste_talk(given: Talk) -> dict:
        """One turn of the onboarding chat with the Default AI: the next question, or the draft notes. Only this
        conversation goes to the AI; nothing is saved."""
        turns = [turn.model_dump() for turn in given.turns]
        if not turns:
            return {"question": taste.FIRST_QUESTION}
        write = taste.must_write(turns, given.review)
        if write and not any((turn["answer"] or "").strip() for turn in turns):
            return {"notes": ""}  # every question skipped: they write their own
        id = ai.id()
        if not id:
            raise HTTPException(409, "No AI is set up.")
        name = AI_NAMES.get(id, id)
        if given.ai != id:  # the screen is behind a switch: the reply must not go to an AI the user didn't see
            raise HTTPException(409, f"The Default AI is now {name}. Your reply wasn't sent.")
        reply = ask_about_taste(id, taste.TALK_INSTRUCTIONS, taste.talk_text(turns, given.review), taste.TALK_SECONDS)
        try:
            return taste.talk_reply(reply, write)
        except taste.BadTalk:
            raise HTTPException(502, f"{name}'s answer didn't come out right.")

    def ask_about_taste(id: str, instructions: str, text: str, seconds: float) -> str:
        """One one-shot question about Taste to `id` (fresh, no tools, in an empty folder: nothing of the library is
        near). Its answer's text, or an HTTPException in words to show."""
        name = AI_NAMES.get(id, id)
        cwd = room / "taste"
        cwd.mkdir(parents=True, exist_ok=True)
        try:
            reply = engines[id].ask_once(cwd, instructions, text, threading.Event(), seconds, model=model(id))
        except claude_cli.HelperFailed as failed:
            raise HTTPException(502, f"{name} stopped: {failed}")
        if reply.problem == "signed_out":
            raise HTTPException(409, f"{name} isn't signed in.")
        if reply.problem == "usage_limit":
            raise HTTPException(429, f"{name} hit its usage limit.")
        if reply.error or reply.stopped:
            raise HTTPException(502, reply.error or f"{name} took too long to answer.")
        return reply.text

    @app.put("/api/taste/answers/{video}")
    def answer_worth_it(video: str, given: TasteAnswer) -> dict:
        """How much was worth it?: the user's answer for this Video, kept on this Mac (a new one replaces the old).
        Nothing is sent anywhere."""
        found = library().find(video)
        if not found:
            raise HTTPException(404, "No such Video")
        taste.answer(settings_dir, video, found[1].get("title") or "", given.answer, given.why)
        return taste_view()

    @app.delete("/api/taste/answers/{video}")
    def undo_answer(video: str) -> dict:
        """Undo: the answer goes; `restore` offers the notes from before a change it fed, if the user accepted one."""
        restore = taste.unanswer(settings_dir, video)
        return taste_view() | {"restore": restore}

    @app.post("/api/taste/review")
    def review_taste(given: TasteReview) -> dict:
        """Ask Claude/Codex: the replies picked and the current notes (never a Transcript) go to the AI named on
        screen, only if the notes are shared with it, for at most one suggested edit (kept until Use change or
        Dismiss) or nothing to change."""
        id = ai.id()
        if not id:
            raise HTTPException(409, "No AI is set up.")
        if given.ai != id:
            raise HTTPException(409, f"The Default AI is now {AI_NAMES.get(id, id)}. Nothing was sent.")
        try:
            notes, revision, chosen = taste.start_review(settings_dir, id, given.videos)
        except taste.CantReview as refused:
            raise HTTPException(409, str(refused))
        reply = ask_about_taste(id, taste.REVIEW_INSTRUCTIONS, taste.review_text(notes, chosen), taste.REVIEW_SECONDS)
        try:
            change = taste.suggestion_reply(reply, notes, chosen)
        except taste.BadSuggestion:
            raise HTTPException(502, f"{AI_NAMES.get(id, id)}'s answer didn't come out right.")
        try:
            taste.finish_review(settings_dir, id, revision, chosen, change)
        except taste.CantReview as late:
            raise HTTPException(409, str(late))
        return taste_view()

    @app.post("/api/taste/suggestion")
    def decide_suggestion(given: TasteDecision) -> dict:
        """Use change (the notes change, the old ones go into the history) or Dismiss. Either closes the batch."""
        try:
            if not taste.decide(settings_dir, given.use):
                raise HTTPException(404, "No suggested change")
        except taste.NotesChanged:
            raise HTTPException(409, "Your notes changed since this suggestion, so it wasn’t used. Review again.")
        return taste_view()

    @app.post("/api/episodes/{id}/chats", status_code=201)
    def new_chat(id: str, new: NewChat) -> dict:
        if not new.text.strip():
            raise HTTPException(422, "Ask something")
        found, default = ais()
        if new.ai and new.ai not in [a["id"] for a in found]:
            raise HTTPException(422, "That AI isn't set up")
        ai_id = new.ai or default or "claude"  # none set up: the Chat says what's missing when it answers
        return {"chat": chat_call(lambda: chats.start(id, new.text.strip(), ai=ai_id,
                                                         topic=new.topic.model_dump() if new.topic else None,
                                                         continued_from=new.continued_from))}

    @app.post("/api/episodes/{id}/chats/{chat}/messages", status_code=202)
    def ask(id: str, chat: str, question: Question) -> dict:
        if not question.text.strip():
            raise HTTPException(422, "Ask something")
        return {"chat": chat_call(lambda: chats.ask(id, chat, question.text.strip()))}

    @app.patch("/api/episodes/{id}/chats/{chat}")
    def rename_chat(id: str, chat: str, rename: Rename) -> dict:
        if not rename.name.strip():
            raise HTTPException(422, "Give it a name")
        return {"chat": chat_call(lambda: chats.rename(id, chat, rename.name))}

    @app.delete("/api/episodes/{id}/chats/{chat}")
    def delete_chat(id: str, chat: str) -> dict:
        """Its files go to the Trash. Its Kept answers stay."""
        chat_call(lambda: chats.delete(id, chat))
        return {}

    @app.post("/api/episodes/{id}/chats/{chat}/leave", status_code=202)
    def leave_chat(id: str, chat: str) -> dict:
        """The user left this Chat: if it changed, its Recap is written."""
        chat_call(lambda: chats.leave(id, chat))
        return {}

    @app.post("/api/episodes/{id}/chats/{chat}/stop")
    def stop_answer(id: str, chat: str, how: StopHow | None = None) -> dict:
        chat_call(lambda: chats.stop(id, chat, force=bool(how and how.force)) or {})
        return {}

    @app.get("/api/episodes/{id}/kept")
    def list_kept(id: str) -> dict:
        return {"kept": chat_call(lambda: chats.kept(id))}

    @app.post("/api/episodes/{id}/kept", status_code=201)
    def keep(id: str, keep: Keep) -> JSONResponse:
        entry, new = chat_call(lambda: chats.keep(id, keep.chat, keep.message))
        return JSONResponse({"kept": entry}, status_code=201 if new else 200)

    @app.delete("/api/episodes/{id}/kept/{kept}")
    def let_go(id: str, kept: str) -> dict:
        chat_call(lambda: chats.let_go(id, kept) or {})
        return {}

    def engine(id: str):
        if id not in engines:
            raise HTTPException(404, "No such AI")
        return engines[id]

    @app.get("/api/{ai_id}/sign-in")
    def ai_signed_in(ai_id: str) -> dict:
        """Is that AI (claude, codex) signed in? Null: not installed, or it wouldn't say. Not installed: its official
        one-line install, for the user to run."""
        found = engine(ai_id)
        signed_in = found.signed_in()
        if signed_in:  # Speaker names and Summaries waiting for sign-in carry on
            ai.signed_in(ai_id)
            line.wake()
        return {"signed_in": signed_in, "installed": found.installed(), "install_command": found.INSTALL_COMMAND}

    @app.post("/api/{ai_id}/sign-in")
    def ai_sign_in(ai_id: str) -> dict:
        """Open macOS Terminal running the real `claude auth login` / `codex login`. Never our own login screen."""
        found = engine(ai_id)
        command = found.login_command()
        if not command:
            raise HTTPException(404, f"{found.name} isn't installed")
        mac.run_in_terminal(command)
        return {}

    @app.post("/api/code")
    def code() -> dict:
        """A one-time opening code (good for a minute), for the launcher's new window."""
        return {"code": codes.new()}

    @app.get("/api/windows")
    def windows() -> dict:
        """How many app windows are open (one live-updates stream each). The launcher opens one only at 0."""
        return {"windows": events.listeners()}

    @app.get("/api/problems")
    def problems() -> dict:
        return {"problems": all_problems()}

    @app.post("/api/problems/{problem}/fix")
    def fix_problem(problem: str) -> dict:
        """A banner's button: Check again (disk_full), Retry (models), Try again (ytdlp_update)."""
        if problem == "disk_full":
            disk.room()
            line.wake()
        elif problem == "models":
            models.start()
        elif problem == "ytdlp_update":
            threading.Thread(target=updates.now, daemon=True).start()
        else:
            raise HTTPException(404, "No such problem")
        return {"problems": all_problems()}

    @app.get("/api/update")
    def get_update() -> dict:
        """Mull's own updates: up to date, or a newer version to update to (Settings › About)."""
        return self_update.view()

    @app.post("/api/update/check")
    def check_update() -> dict:
        """Settings opened: ask GitHub again now."""
        return self_update.check()

    @app.post("/api/update")
    def update_now(given: UpdateWhen | None = None) -> dict:
        """Update and restart: upgrade in the background (progress goes out live as `update`), then restart. Never
        while something is working (409), unless `when_done`: then it waits for that first."""
        try:
            return self_update.update(when_done=bool(given and given.when_done))
        except Busy as busy:
            raise HTTPException(409, str(busy))

    @app.get("/api/setup")
    def get_setup() -> dict:
        """The Setup page (spec §4): shown on the first open only. Its Models and AI rows. Asking again is Check
        again: an AI found now lets Summaries waiting for one carry on."""
        found = [{"id": id, "name": engine.name, "installed": engine.installed()} for id, engine in engines.items()]
        if any(ai["installed"] for ai in found):
            line.wake()
        return {
            "show": not settings.read(settings_dir).get("setup_seen"),
            "models": models.state(),
            "ais": found,
            "install_command": claude_cli.INSTALL_COMMAND,
        }

    @app.post("/api/setup/seen")
    def setup_seen() -> dict:
        """The Setup page was shown: it never comes back."""
        settings.save(settings_dir, setup_seen=True)
        return {}

    @app.post("/api/models/retry")
    def retry_models() -> dict:
        """Retry after the model download failed."""
        models.start()
        return {"models": models.state()}

    @app.get("/api/episodes/{id}/thumbnail.jpg")
    def thumbnail(id: str) -> FileResponse:
        found = library().find(id)
        if not found or not (found[0] / "thumbnail.jpg").is_file():
            raise HTTPException(404, "No thumbnail")
        return FileResponse(found[0] / "thumbnail.jpg", media_type="image/jpeg")

    @app.get("/")
    @app.get("/index.html")
    def page() -> HTMLResponse:
        """The web app, saying the saved Look and light style on <html> so it paints in them (no flash). Its inline
        boot script turns "system" into light or dark before first paint."""
        html = (STATIC_DIR / "index.html").read_text()
        start = f'<html lang="en" data-look="{settings.look(settings_dir)}" ' \
                f'data-light="{settings.light_style(settings_dir)}">'
        return HTMLResponse(html.replace('<html lang="en">', start, 1), headers={"cache-control": "no-store"})

    app.mount("/", WebApp(directory=STATIC_DIR, html=True), name="web")
    return app


class WebApp(StaticFiles):
    """The built web app's files. Those in assets/ are named by their content (see web/vite.config.ts), so the window
    keeps them for good and a new build can't be hidden behind an old one. The rest (the favicon) it checks each time."""

    def file_response(self, full_path, stat_result, scope, status_code=200):
        response = super().file_response(full_path, stat_result, scope, status_code)
        kept = scope["path"].startswith("/assets/")
        response.headers["cache-control"] = "public, max-age=31536000, immutable" if kept else "no-cache"
        return response
