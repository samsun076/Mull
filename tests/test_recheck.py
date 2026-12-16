"""Re-check all stamps with my taste (ticket 52): Worth it? (only the first Summary job) again for every Video whose
verdict wasn't made with the current Taste notes, one at a time, behind any running work."""

import json

import httpx
import pytest

from conftest import video
from mull import summary
from test_line import add, status, wait_for
from test_summary import EARLY, ID, NAMES, REST, asked

NOTES = "I stay for hours when people test an AI forecast against serious objections."
MATCHED = json.dumps({"worth_it": EARLY | {"fit": "matched", "if": None, "verdict": "tldr", "parts": [],
                                           "reason": "Re-checked for you."}})
OTHER = "dQw4w9WgXcQ"


@pytest.fixture
def steps():
    return None  # the real steps


def ready(client, id=ID) -> None:
    """A Video is added and its whole Summary written, before any Taste notes."""
    add(client, id)
    wait_for(lambda: status(client, id)["status"] == "ready", seconds=10)


def library(client, claude, *ids) -> None:
    claude.set(answers=[NAMES, json.dumps({"worth_it": EARLY}), REST])
    for id in ids:
        claude.forget()  # each Video's jobs count from its first answer
        ready(client, id)
    claude.forget()


def share(client, ai="claude") -> str:
    return client.put("/api/taste/notes", json={"notes": NOTES, "share": True, "ai": ai}).json()["revision"]


def recheck(client) -> dict:
    return client.get("/api/taste/recheck").json()


def finished(client) -> bool:
    return recheck(client)["state"] in ("done", "stopped")


def worth_it(client, id=ID) -> dict:
    return client.get(f"/api/episodes/{id}/summary").json()["summary"]["worth_it"]


def test_re_check_redoes_only_worth_it_with_the_notes_and_keeps_the_old_verdict_as_an_older_version(opened, claude):
    _, client = opened
    library(client, claude, ID)
    revision = share(client)
    assert recheck(client)["stale"] == 1
    claude.set(answer=MATCHED)

    started = client.post("/api/taste/recheck", json={"ai": "claude"})

    assert started.status_code == 200
    wait_for(lambda: finished(client), seconds=10)
    [only] = asked(claude)  # one AI job: Worth it?, with the notes; never the rest of the Summary
    assert NOTES in only and only.endswith(summary.WORTH_IT_ASK)
    assert (worth_it(client)["taste"], worth_it(client)["reason"]) == (revision, "Re-checked for you.")
    now = client.get(f"/api/episodes/{ID}/summary").json()
    assert now["summary"]["theme"] == json.loads(REST)["theme"]  # the rest of the Summary stays as it was
    assert len(now["older"]) == 1  # the old verdict can be switched back
    assert status(client, ID)["worth_it"]["reason"] == "Re-checked for you."  # Home's stamp
    assert (recheck(client)["stale"], recheck(client)["checked"], recheck(client)["failed"]) == (0, 1, [])


def test_the_count_leaves_out_videos_already_judged_with_the_current_notes(opened, claude):
    _, client = opened
    library(client, claude, ID)
    revision = share(client)
    claude.set(answers=[MATCHED])
    client.post("/api/taste/recheck", json={"ai": "claude"})
    wait_for(lambda: finished(client), seconds=10)
    assert recheck(client)["stale"] == 0 and worth_it(client)["taste"] == revision

    client.put("/api/taste/notes", json={"notes": NOTES + " I skip life stories."})  # a new revision

    assert recheck(client)["stale"] == 1


@pytest.mark.parametrize("how", ["no notes shared", "paused", "another AI named"])
def test_a_run_is_refused_unless_the_notes_are_shared_with_the_ai_named_in_the_confirm(opened, claude, how):
    _, client = opened
    library(client, claude, ID)
    if how == "paused":
        share(client)
        client.patch("/api/taste", json={"share": False})
    elif how == "another AI named":
        share(client)
        client.patch("/api/settings", json={"default_ai": "codex"})
        client.patch("/api/taste", json={"share": True, "ai": "codex"})

    response = client.post("/api/taste/recheck", json={"ai": "claude"})

    assert response.status_code == 409 and response.json()["detail"]
    assert claude.runs() == [] and recheck(client)["state"] == "idle"


def two_videos(client, claude, ytdlp) -> None:
    ytdlp.answers[OTHER] = video(OTHER)
    library(client, claude, ID, OTHER)
    share(client)


def test_stop_finishes_the_current_video_and_leaves_the_rest(opened, claude, ytdlp):
    _, client = opened
    two_videos(client, claude, ytdlp)
    claude.set(answer=MATCHED, seconds=1)
    client.post("/api/taste/recheck", json={"ai": "claude"})
    wait_for(lambda: claude.runs())

    assert client.post("/api/taste/recheck/stop").json()["state"] == "stopping"

    wait_for(lambda: finished(client), seconds=10)
    got = recheck(client)
    assert (got["state"], got["checked"], got["total"], got["stale"]) == ("stopped", 1, 2, 1)
    assert len(claude.runs()) == 1


@pytest.mark.parametrize("meanwhile", ["switch to Codex", "Pause", "Erase"])
def test_pause_erase_or_an_ai_switch_stops_the_run_at_once_and_no_notes_reach_another_ai(
        opened, claude, codex, ytdlp, meanwhile):
    _, client = opened
    two_videos(client, claude, ytdlp)
    before = worth_it(client)
    claude.set(hold=True, answer=MATCHED)
    codex.set(answer=MATCHED)
    client.post("/api/taste/recheck", json={"ai": "claude"})
    wait_for(lambda: any(NOTES in text for text in asked(claude)))  # the first Video's job has them, and hangs

    if meanwhile == "switch to Codex":
        client.patch("/api/settings", json={"default_ai": "codex"})
    elif meanwhile == "Pause":
        client.patch("/api/taste", json={"share": False})
    else:
        client.delete("/api/taste")

    wait_for(lambda: finished(client), seconds=10)
    got = recheck(client)
    assert (got["state"], got["checked"], got["why"]) == (
        "stopped", 0, {"switch to Codex": "switched", "Pause": "paused", "Erase": "erased"}[meanwhile])
    assert len(asked(claude)) == 1  # no other Video, no retry
    assert NOTES not in json.dumps(codex.log())
    assert {worth_it(client, id)["taste"] for id in (ID, OTHER)} == {None}  # old stamps kept
    assert worth_it(client) == before


def test_a_new_paste_goes_first_and_the_run_waits_for_it(opened, claude, ytdlp):
    _, client = opened
    two_videos(client, claude, ytdlp)
    third = "aaaaaaaaaaa"
    ytdlp.answers[third] = video(third)
    claude.set(answers=[{"answer": MATCHED, "seconds": 2}, NAMES, json.dumps({"worth_it": EARLY}), REST, MATCHED])
    client.post("/api/taste/recheck", json={"ai": "claude"})
    wait_for(lambda: claude.runs())

    add(client, third)

    wait_for(lambda: status(client, third)["status"] == "ready", seconds=10)
    wait_for(lambda: finished(client), seconds=10)
    texts = asked(claude)  # the first Video's re-check, the new Video's three jobs, then the second Video's re-check
    assert len(texts) == 5 and texts[3].endswith('without "worth_it".\n')
    assert NOTES in texts[4] and texts[4].endswith(summary.WORTH_IT_ASK)
    assert recheck(client)["checked"] == 2


def test_a_video_that_can_t_be_re_checked_keeps_its_stamp_is_counted_and_retry_does_only_it(opened, claude, ytdlp):
    _, client = opened
    two_videos(client, claude, ytdlp)
    claude.set(answers=["Not JSON.", "Not JSON either.", MATCHED])  # the first Video's two tries are bad output
    client.post("/api/taste/recheck", json={"ai": "claude"})
    wait_for(lambda: finished(client), seconds=10)

    got = recheck(client)
    assert (got["state"], got["checked"], got["failed"], got["stale"]) == ("done", 1, [ID], 1)
    assert worth_it(client)["taste"] is None

    claude.forget()
    claude.set(answer=MATCHED)
    client.post("/api/taste/recheck", json={"ai": "claude", "retry": True})
    wait_for(lambda: finished(client), seconds=10)

    assert (recheck(client)["checked"], recheck(client)["total"], recheck(client)["stale"]) == (1, 1, 0)
    assert len(claude.runs()) == 1
