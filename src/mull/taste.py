"""Taste (ticket 50): one plain-text note in the user's own words about what makes a Video worth their time.

It lives in a private file beside settings.json (never in the library or a Video folder), with a dated local history
for Restore. It is shared only with the AI the user agreed to (`shared_with`), and only while that is still the
Default AI: switching the Default AI pauses it until they agree again. Only the first Summary job (Worth it?) gets it.
Each change of the text gets a new revision id, which a verdict keeps instead of the notes.
"""

import json
import os
import re
import threading
import time
import uuid
from datetime import UTC, datetime
from pathlib import Path

FILE = "taste.json"
MOST_HISTORY = 20  # older versions kept for Restore
SESSION_SECONDS = 60  # edits closer together than this are one typing session: one change in the history
_lock = threading.Lock()


def _read(settings_dir: Path) -> dict:
    try:
        saved = json.loads((settings_dir / FILE).read_text())
    except (OSError, ValueError):
        return {}
    return saved if isinstance(saved, dict) else {}


def _write(settings_dir: Path, saved: dict) -> None:
    settings_dir.mkdir(parents=True, exist_ok=True)
    temp = settings_dir / f".{FILE}.tmp"
    temp.write_text(json.dumps(saved, indent=1, ensure_ascii=False))
    temp.chmod(0o600)  # private: only this user
    temp.replace(settings_dir / FILE)


def view(settings_dir: Path, ai: str | None) -> dict:
    """What Settings › Taste shows: the notes, their revision, the Default AI (`ai`, the one they'd go to), the AI
    the user agreed to share them with, whether they are shared now, and the history, newest first."""
    saved = _read(settings_dir)
    notes = saved.get("notes") if isinstance(saved.get("notes"), str) else ""
    shared_with = saved.get("shared_with") if isinstance(saved.get("shared_with"), str) else None
    history = [h for h in saved.get("history") or [] if isinstance(h, dict) and isinstance(h.get("text"), str)]
    return {"notes": notes, "revision": saved.get("revision") if notes else None, "ai": ai,
            "shared_with": shared_with, "sharing": bool(notes.strip() and ai and shared_with == ai),
            "history": [{"at": h.get("at"), "text": h["text"]} for h in history]}


def for_summary(settings_dir: Path, ai: str | None) -> tuple[str, str] | None:
    """The notes and their revision, if they are shared with `ai` (the Default AI writing the Summary) now."""
    now = view(settings_dir, ai)
    return (now["notes"].strip(), now["revision"]) if now["sharing"] else None


def save_notes(settings_dir: Path, notes: str, share_with: str | None = None) -> None:
    """The user's notes, as typed (autosaved) or approved from the onboarding chat. A typing session is one change:
    the text before it goes into the history when a new session starts. `share_with`: they also agreed to share them
    with this AI (Use these notes): always a new change, so the text they replace can be restored."""
    with _lock:
        saved = _read(settings_dir)
        before = saved.get("notes") if isinstance(saved.get("notes"), str) else ""
        now = time.time()
        if notes != before:
            session = float(os.environ.get("MULL_TASTE_SESSION_SECONDS", SESSION_SECONDS))  # debug: quicker
            if before.strip() and (share_with or now - float(saved.get("changed_at") or 0) >= session):
                _remember(saved, before)
            saved |= {"notes": notes, "revision": uuid.uuid4().hex[:12], "changed_at": 0 if share_with else now}
        if share_with:
            saved["shared_with"] = share_with
        _write(settings_dir, saved)


def _remember(saved: dict, text: str) -> None:
    history = [h for h in saved.get("history") or [] if isinstance(h, dict) and h.get("text") != text]
    at = datetime.now(UTC).isoformat(timespec="microseconds")
    saved["history"] = [{"at": at, "text": text}, *history][:MOST_HISTORY]


def restore(settings_dir: Path, at: str) -> bool:
    """An older version (by when it was put away) becomes the notes again; the current one goes into the history.
    False: no such version."""
    with _lock:
        saved = _read(settings_dir)
        history = [h for h in saved.get("history") or [] if isinstance(h, dict)]
        found = next((h for h in history if h.get("at") == at), None)
        if not found:
            return False
        saved["history"] = [h for h in history if h is not found]
        before = saved.get("notes") if isinstance(saved.get("notes"), str) else ""
        if before.strip():
            _remember(saved, before)
        saved |= {"notes": found["text"], "revision": uuid.uuid4().hex[:12], "changed_at": 0}
        _write(settings_dir, saved)
        return True


def share(settings_dir: Path, ai: str | None) -> None:
    """Share the notes with `ai` from now on (the user agreed, naming it), or None: Pause."""
    with _lock:
        saved = _read(settings_dir)
        saved["shared_with"] = ai
        _write(settings_dir, saved)


def erase(settings_dir: Path) -> None:
    """Erase taste data: the notes, their history and the agreement to share them. Existing Summaries stay."""
    with _lock:
        (settings_dir / FILE).unlink(missing_ok=True)


OLD_LINE = re.compile(r"most videos don.t need a full watch", re.I)  # the old default prompt's bias against full


def old_prompt(prompt: dict) -> bool:
    """Is this the user's own Summary prompt, still telling the AI that most videos don't need a full watch?"""
    return bool(prompt.get("edited") and OLD_LINE.search(prompt.get("prompt") or ""))


# ── The onboarding chat (Setup's "Make Worth it? personal", Settings' "Talk to … again") ──
# One short conversation with the Default AI, one question at a time, at most MOST_QUESTIONS, then a first-person
# draft the user edits. Each turn is a one-shot question with the whole conversation so far: no Video, library,
# Chat or Recap goes in, and nothing is saved until the user picks Use these notes.

MOST_QUESTIONS = 4
TALK_SECONDS = 2 * 60
FIRST_QUESTION = "What’s the last conversation you didn’t want to end?"
TALK_INSTRUCTIONS = """You help a listener write short Taste notes for Mull, an app that tells them whether a long
Video (a podcast, an interview, a talk) is worth their time: the full listen, a few best parts, or just the TL;DR.
The notes are given to an AI later, with a Video's Transcript, to judge that Video for this listener.

Ask one short, friendly question at a time, following their last answer. Find out what keeps them listening (the
ideas, or hearing someone push back), whether they usually know a subject only from headlines or have read the
work, what they happily skip, and how they listen. Ask about a distinction only when it matters to them. Stop
sooner if they have already covered it. Never ask for their name, work or other private details beyond what they
offer. You know nothing about their library, their Videos or their Chats, and you never need to.

The notes: a few short first-person sentences, in plain words, using only what they said. Don't invent preferences,
history or examples. Leave out what they didn't cover. No headings or lists. At most about 80 words.

Reply with JSON only, no other words: {"question": "…"} to ask the next question, or {"notes": "…"} when you have
enough or are told to write the notes now."""


class BadTalk(Exception):
    """The AI's reply isn't a question or a draft (or a question when the draft was asked for)."""


def talk_text(turns: list[dict], review: bool) -> str:
    """What the AI is told for the next turn: the conversation so far, then whether to ask or write the notes."""
    out = ["The conversation so far:"]
    for turn in turns:
        out += [f"Mull: {turn['question']}", f"Listener: {turn.get('answer') or '(skipped)'}"]
    left = MOST_QUESTIONS - len(turns)
    if review or left <= 0:
        out += ["", "Write the notes now."]
    else:
        out += ["", f"Ask the next question, or write the notes if they have covered what matters. "
                    f"Questions left: {left}."]
    return "\n".join(out) + "\n"


def must_write(turns: list[dict], review: bool) -> bool:
    return review or len(turns) >= MOST_QUESTIONS


def talk_reply(reply: str, write: bool) -> dict:
    """The AI's reply → {"question": …} or {"notes": …}. `write`: the notes were asked for. Raises BadTalk."""
    found = re.search(r"\{.*\}", reply or "", re.S)
    try:
        given = json.loads(found.group(0)) if found else None
    except ValueError:
        given = None
    if isinstance(given, dict) and isinstance(given.get("notes"), str):
        return {"notes": given["notes"].strip()}
    if not write and isinstance(given, dict) and isinstance(given.get("question"), str) and given["question"].strip():
        return {"question": re.sub(r"\s+", " ", given["question"]).strip()}
    raise BadTalk(reply)
