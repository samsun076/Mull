"""Taste part 2 (ticket 51): "How much was worth it?" answers, kept on this Mac, and one suggested edit to the Taste
notes from a review of them, sent only to the AI the notes are shared with, and never with a Transcript."""

import json
import threading
from datetime import UTC, datetime, timedelta

import pytest

from mull import taste
from test_line import add, wait_for

NOTES = "I build AI tools. Show me what broke and how they fixed it."
IDS = ["vid00000001", "vid00000002", "vid00000003", "vid00000004", "vid00000005", "vid00000006", "vid00000007",
       "vid00000008"]
TRANSCRIPT_WORDS = "Welcome back."  # the fake Video's first Transcript line (see conftest)


@pytest.fixture
def ytdlp(ytdlp):
    from conftest import video
    for n, id in enumerate(IDS, 1):
        ytdlp.answers[id] = video(id=id, title=f"Video {n}")
    return ytdlp


@pytest.fixture
def library(opened):
    """The Videos are in the library (In line: no step runs)."""
    _, client = opened
    for id in IDS:
        add(client, id)
    wait_for(lambda: len(client.get("/api/episodes").json()["episodes"]) == len(IDS))
    return client


def tap(client, id, answer, why=None):
    return client.put(f"/api/taste/answers/{id}", json={"answer": answer, "why": why})


def get(client) -> dict:
    return client.get("/api/taste").json()


def share(client, notes=NOTES):
    client.put("/api/taste/notes", json={"notes": notes, "share": True, "ai": "claude"})


def sent(claude) -> list[str]:
    return [m["message"]["content"] for m in claude.got() if m["type"] == "user"]


def suggest(change) -> str:
    return json.dumps({"change": change})


ADD = {"kind": "add", "old": None, "new": "Give me the debugging steps even if they take a while.",
       "why": "You mentioned debugging in two replies.", "from": IDS[:2]}


# ── answers ──

def test_a_tap_is_kept_on_this_mac_and_a_new_answer_replaces_the_old_one(library, settings_dir, claude):
    client = library

    tap(client, IDS[0], "parts")
    got = tap(client, IDS[0], "all", why="The debugging story.").json()

    [answer] = got["answers"]
    assert (answer["video"], answer["title"], answer["answer"], answer["why"]) == (IDS[0], "Video 1", "all",
                                                                                   "The debugging story.")
    assert answer["at"]
    assert "The debugging story." in (settings_dir / taste.FILE).read_text()
    assert claude.runs() == []  # a tap sends nothing


def test_undo_removes_the_answer(library):
    client = library
    tap(client, IDS[0], "tldr")

    got = client.delete(f"/api/taste/answers/{IDS[0]}").json()

    assert got["answers"] == [] and got["restore"] is None


def test_an_answer_for_a_video_not_in_the_library_or_a_made_up_answer_is_refused(library):
    client = library
    assert tap(client, "nosuchvideo", "all").status_code == 404
    assert tap(client, IDS[0], "loved it").status_code == 422


def test_erase_also_removes_answers_and_a_pending_suggestion(library, claude):
    client = library
    share(client)
    for id in IDS[:3]:
        tap(client, id, "parts")
    claude.set(answer=suggest(ADD))
    client.post("/api/taste/review", json={"ai": "claude", "videos": IDS[:3]})

    got = client.delete("/api/taste").json()

    assert (got["answers"], got["review"], got["suggestion"]) == ([], [], None)


# ── which answers are reviewed: the recency window ──

def test_review_is_offered_after_3_answers_from_different_videos(library):
    client = library
    tap(client, IDS[0], "parts")
    tap(client, IDS[0], "all")  # the same Video again: still one answer
    tap(client, IDS[1], "parts")
    assert get(client)["offer_review"] is False

    tap(client, IDS[2], "tldr")

    assert get(client)["offer_review"] is True
    assert [a["video"] for a in get(client)["review"]] == [IDS[2], IDS[1], IDS[0]]  # newest first


def test_the_review_takes_at_most_the_6_newest_answers_from_the_past_60_days(library, monkeypatch):
    client = library
    now = datetime.now(UTC)
    for n, id in enumerate(IDS):  # IDS[0] 70 days ago … IDS[7] today
        monkeypatch.setattr(taste, "now", lambda days=[70, 50, 40, 30, 20, 10, 5, 0][n]: now - timedelta(days=days))
        tap(client, id, "parts")
    monkeypatch.setattr(taste, "now", lambda: now)

    assert [a["video"] for a in get(client)["review"]] == list(reversed(IDS[2:]))  # not 70 days old, not the 7th
    assert [a["days"] for a in get(client)["review"]] == [0, 5, 10, 20, 30, 40]


def test_the_ai_sees_each_answer_s_age_and_whether_it_is_from_the_last_14_days(library, claude, monkeypatch):
    client = library
    share(client)
    now = datetime.now(UTC)
    monkeypatch.setattr(taste, "now", lambda: now - timedelta(days=30))
    tap(client, IDS[0], "all")
    monkeypatch.setattr(taste, "now", lambda: now)
    tap(client, IDS[1], "parts", why="Show me how they debugged it.")
    claude.set(answer=suggest(None))

    client.post("/api/taste/review", json={"ai": "claude", "videos": IDS[:2]})

    [said] = sent(claude)
    assert '"Video 2": Just parts (today, recent). Why: "Show me how they debugged it."' in said
    assert '"Video 1": All of it (30 days ago)' in said
    assert "recent" in taste.REVIEW_INSTRUCTIONS and "14 days" in taste.REVIEW_INSTRUCTIONS


# ── what is sent ──

def test_ask_sends_only_the_chosen_answers_and_the_notes_never_a_transcript(library, claude):
    client = library
    share(client)
    for id in IDS[:3]:
        tap(client, id, "parts", why=f"Why {id}.")
    claude.set(answer=suggest(ADD | {"from": IDS[:2]}))

    got = client.post("/api/taste/review", json={"ai": "claude", "videos": IDS[:2]}).json()  # one removed

    [run] = claude.runs()
    assert run["prompt"] == taste.REVIEW_INSTRUCTIONS
    [said] = sent(claude)
    assert json.dumps(NOTES) in said
    assert "Why vid00000001." in said and "Why vid00000002." in said and "Why vid00000003." not in said
    assert "Video 3" not in said and TRANSCRIPT_WORDS not in said
    assert got["suggestion"]["new"] == ADD["new"]


def test_ask_goes_only_to_the_ai_the_notes_are_shared_with_and_named_on_screen(library, claude, codex):
    client = library
    share(client)
    for id in IDS[:3]:
        tap(client, id, "parts")

    client.patch("/api/settings", json={"default_ai": "codex"})  # paused until they agree to share with Codex
    response = client.post("/api/taste/review", json={"ai": "codex", "videos": IDS[:3]})
    assert response.status_code == 409

    client.patch("/api/settings", json={"default_ai": "claude"})
    response = client.post("/api/taste/review", json={"ai": "codex", "videos": IDS[:3]})  # the screen is behind
    assert response.status_code == 409 and "Claude" in response.json()["detail"]

    client.patch("/api/taste", json={"share": False})  # Pause
    assert client.post("/api/taste/review", json={"ai": "claude", "videos": IDS[:3]}).status_code == 409
    assert claude.runs() == [] and codex.runs() == []


def test_ask_works_with_codex_once_the_notes_are_shared_with_it(library, claude, codex):
    client = library
    client.patch("/api/settings", json={"default_ai": "codex"})
    client.put("/api/taste/notes", json={"notes": NOTES, "share": True, "ai": "codex"})
    tap(client, IDS[0], "all", why="Loved the debugging.")
    codex.set(answer=suggest(None))

    got = client.post("/api/taste/review", json={"ai": "codex", "videos": [IDS[0]]}).json()

    assert got["suggestion"] is None
    [start] = codex.got("thread/start")
    assert start["params"]["developerInstructions"] == taste.REVIEW_INSTRUCTIONS
    assert claude.runs() == []


def test_only_answers_from_the_review_can_be_sent(library, claude, monkeypatch):
    client = library
    share(client)
    now = datetime.now(UTC)
    monkeypatch.setattr(taste, "now", lambda: now - timedelta(days=61))
    tap(client, IDS[0], "all")
    monkeypatch.setattr(taste, "now", lambda: now)

    response = client.post("/api/taste/review", json={"ai": "claude", "videos": [IDS[0]]})

    assert response.status_code == 409 and claude.runs() == []


# ── one suggested edit ──

def review(client, claude, change, videos=None, why=None):
    share(client)
    for id in videos or IDS[:3]:
        tap(client, id, "parts", why=why)
    claude.set(answer=suggest(change))
    return client.post("/api/taste/review", json={"ai": "claude", "videos": videos or IDS[:3]}).json()


def test_a_suggested_edit_changes_nothing_until_use_change(library, claude):
    client = library
    got = review(client, claude, ADD)

    assert got["suggestion"] | {"at": None} == {
        "kind": "add", "old": None, "new": ADD["new"], "why": ADD["why"], "from": IDS[:2], "at": None,
        "titles": ["Video 1", "Video 2"]}
    assert get(client)["notes"] == NOTES and get(client)["suggestion"]["new"] == ADD["new"]

    got = client.post("/api/taste/suggestion", json={"use": True}).json()

    assert got["notes"] == f"{NOTES}\n\n{ADD['new']}"
    assert got["suggestion"] is None and got["review"] == []  # the batch is closed
    [before] = got["history"]
    assert (before["text"], before["from"]) == (NOTES, IDS[:2])  # in the history, for Restore


def test_dismiss_closes_the_batch_and_keeps_the_notes(library, claude):
    client = library
    review(client, claude, ADD)

    got = client.post("/api/taste/suggestion", json={"use": False}).json()

    assert (got["notes"], got["suggestion"], got["review"], got["history"]) == (NOTES, None, [], [])


def test_a_replacement_and_a_deletion_use_the_exact_words(library, claude):
    client = library
    review(client, claude, {"kind": "replace", "old": "Show me what broke", "new": "Show me the failures",
                            "why": "Two replies.", "from": IDS[:2]})
    assert client.post("/api/taste/suggestion", json={"use": True}).json()["notes"] == (
        "I build AI tools. Show me the failures and how they fixed it.")

    for id in IDS[3:6]:
        tap(client, id, "tldr")
    claude.set(answer=suggest({"kind": "delete", "old": " Show me the failures and how they fixed it.", "new": None,
                               "why": "Three TL;DRs.", "from": IDS[3:6]}))
    client.post("/api/taste/review", json={"ai": "claude", "videos": IDS[3:6]})
    assert client.post("/api/taste/suggestion", json={"use": True}).json()["notes"] == "I build AI tools."


def test_nothing_to_change_is_a_fine_result_and_closes_the_batch(library, claude):
    client = library

    got = review(client, claude, None)

    assert (got["suggestion"], got["notes"], got["review"]) == (None, NOTES, [])


def test_a_single_unexplained_disagreement_never_becomes_a_new_rule(library, claude):
    client = library

    got = review(client, claude, ADD | {"from": [IDS[0]]})

    assert got["suggestion"] is None and get(client)["notes"] == NOTES


def test_a_single_reply_with_a_clear_reason_can_stand_alone(library, claude):
    client = library

    got = review(client, claude, ADD | {"from": [IDS[0]]}, videos=[IDS[0]], why="Never give me sports.")

    assert got["suggestion"]["from"] == [IDS[0]]


@pytest.mark.parametrize("bad", [
    {"kind": "replace", "old": "words not in the notes", "new": "x", "why": "w", "from": IDS[:2]},
    {"kind": "add", "old": None, "new": "", "why": "w", "from": IDS[:2]},
    {"kind": "rewrite everything", "old": None, "new": "x", "why": "w", "from": IDS[:2]},
])
def test_a_suggestion_that_doesnt_fit_the_notes_is_bad_output_and_the_batch_stays(library, claude, bad):
    client = library
    share(client)
    for id in IDS[:3]:
        tap(client, id, "parts")
    claude.set(answer=suggest(bad))

    response = client.post("/api/taste/review", json={"ai": "claude", "videos": IDS[:3]})

    assert response.status_code == 502
    assert get(client)["suggestion"] is None and len(get(client)["review"]) == 3


def test_a_suggestion_against_notes_edited_since_is_not_applied(library, claude):
    client = library
    review(client, claude, ADD)
    client.put("/api/taste/notes", json={"notes": NOTES + " Edited by hand."})

    response = client.post("/api/taste/suggestion", json={"use": True})

    assert response.status_code == 409
    got = get(client)
    assert got["notes"] == NOTES + " Edited by hand." and got["suggestion"] is None and len(got["review"]) == 3


def test_a_late_reply_after_erase_is_ignored(library, claude):
    client = library
    share(client)
    for id in IDS[:3]:
        tap(client, id, "parts")
    claude.set(answer=suggest(ADD), seconds=1)
    late = {}
    asking = threading.Thread(target=lambda: late.update(r=client.post(
        "/api/taste/review", json={"ai": "claude", "videos": IDS[:3]})))
    asking.start()
    wait_for(lambda: claude.runs())
    client.delete("/api/taste")
    asking.join()

    assert late["r"].status_code == 409
    got = get(client)
    assert (got["notes"], got["suggestion"], got["answers"]) == ("", None, [])


# ── undo after an accepted change offers to restore the note ──

def test_undo_of_an_answer_that_fed_an_accepted_change_offers_the_notes_from_before(library, claude):
    client = library
    review(client, claude, ADD)
    client.post("/api/taste/suggestion", json={"use": True})

    got = client.delete(f"/api/taste/answers/{IDS[0]}").json()

    assert got["restore"]["text"] == NOTES and got["restore"]["at"]
    assert client.post("/api/taste/restore", json={"at": got["restore"]["at"]}).json()["notes"] == NOTES

    assert client.delete(f"/api/taste/answers/{IDS[2]}").json()["restore"] is None  # it didn't feed the change


# ── the onboarding chat asks for a concrete example (carried over from #96's calibration) ──

def test_the_onboarding_chat_asks_once_for_a_concrete_example_and_keeps_it_in_the_user_s_words():
    assert "Name a conversation you listened to all the way through" in taste.TALK_INSTRUCTIONS
    assert "their own words" in taste.TALK_INSTRUCTIONS
