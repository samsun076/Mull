"""Taste (ticket 50): the user's Taste notes, kept on this Mac beside the settings, shared only with the AI they agreed
to, and only with the first Summary job (Worth it?)."""

import json

import httpx
import pytest

from mull import summary, taste

NOTES = "I build AI tools. I'll stay for hours when people test an AI forecast against serious objections."


def get(client) -> dict:
    return client.get("/api/taste").json()


def test_taste_starts_empty_and_not_shared(opened):
    _, client = opened

    got = get(client)

    assert (got["notes"], got["sharing"], got["shared_with"], got["history"]) == ("", False, None, [])
    assert got["ai"] == "claude"  # the AI it would go to: named before Taste is turned on


def test_use_these_notes_saves_them_beside_the_settings_and_shares_them_with_the_default_ai(
        opened, settings_dir, episode_folder):
    _, client = opened

    got = client.put("/api/taste/notes", json={"notes": NOTES, "share": True, "ai": "claude"}).json()

    assert (got["notes"], got["sharing"], got["shared_with"]) == (NOTES, True, "claude")
    assert got["revision"]
    assert json.loads((settings_dir / taste.FILE).read_text())["notes"] == NOTES
    assert not any(NOTES in path.read_text() for path in episode_folder.rglob("*") if path.is_file())


def test_edits_in_one_typing_session_are_one_change_and_restore_brings_an_older_one_back(opened, monkeypatch):
    _, client = opened
    client.put("/api/taste/notes", json={"notes": "First."})
    client.put("/api/taste/notes", json={"notes": "First, then"})
    client.put("/api/taste/notes", json={"notes": "First, then more."})  # still typing: no new history
    assert [h["text"] for h in get(client)["history"]] == []

    monkeypatch.setenv("MULL_TASTE_SESSION_SECONDS", "0")  # a minute later, sped up: the next edit is a new session
    got = client.put("/api/taste/notes", json={"notes": "Second."}).json()
    assert [h["text"] for h in got["history"]] == ["First, then more."] and got["history"][0]["at"]

    got = client.post("/api/taste/restore", json={"at": got["history"][0]["at"]}).json()
    assert got["notes"] == "First, then more."
    assert [h["text"] for h in got["history"]] == ["Second."]


def test_use_these_notes_right_after_a_hand_edit_still_keeps_the_hand_edit_in_the_history(opened):
    _, client = opened
    client.put("/api/taste/notes", json={"notes": "Typed by hand."})

    got = client.put("/api/taste/notes", json={"notes": NOTES, "share": True, "ai": "claude"}).json()

    assert got["notes"] == NOTES and [h["text"] for h in got["history"]] == ["Typed by hand."]


def test_a_new_revision_only_when_the_notes_change(opened):
    _, client = opened
    first = client.put("/api/taste/notes", json={"notes": NOTES}).json()["revision"]
    assert client.put("/api/taste/notes", json={"notes": NOTES}).json()["revision"] == first
    assert client.put("/api/taste/notes", json={"notes": NOTES + " More."}).json()["revision"] != first


def test_pause_stops_sharing_and_keeps_the_notes(opened):
    _, client = opened
    client.put("/api/taste/notes", json={"notes": NOTES, "share": True, "ai": "claude"})

    got = client.patch("/api/taste", json={"share": False}).json()
    assert (got["notes"], got["sharing"], got["shared_with"]) == (NOTES, False, None)

    got = client.patch("/api/taste", json={"share": True, "ai": "claude"}).json()
    assert (got["sharing"], got["shared_with"]) == (True, "claude")


def test_switching_the_default_ai_pauses_sharing_until_the_user_agrees_again(opened):
    _, client = opened
    client.put("/api/taste/notes", json={"notes": NOTES, "share": True, "ai": "claude"})

    client.patch("/api/settings", json={"default_ai": "codex"})
    got = get(client)
    assert (got["ai"], got["sharing"], got["shared_with"]) == ("codex", False, "claude")

    got = client.patch("/api/taste", json={"share": True, "ai": "codex"}).json()
    assert (got["sharing"], got["shared_with"]) == (True, "codex")


@pytest.mark.parametrize("ask", [
    lambda client: client.patch("/api/taste", json={"share": True, "ai": "claude"}),
    lambda client: client.patch("/api/taste", json={"share": True}),  # no AI named: nothing to agree to
    lambda client: client.put("/api/taste/notes", json={"notes": NOTES + " More.", "share": True, "ai": "claude"}),
])
def test_sharing_is_refused_unless_the_ai_named_on_screen_is_still_the_default_ai(opened, ask):
    # Seen in UAT: the screen still said Claude after a switch to Codex, and one click shared the notes with Codex.
    _, client = opened
    client.put("/api/taste/notes", json={"notes": NOTES})
    client.patch("/api/settings", json={"default_ai": "codex"})

    response = ask(client)

    assert response.status_code == 409 and "Codex" in response.json()["detail"]
    got = get(client)
    assert (got["notes"], got["sharing"], got["shared_with"]) == (NOTES, False, None)


def test_an_explicit_pause_stays_paused_when_switching_ais_and_back(opened):
    _, client = opened
    client.put("/api/taste/notes", json={"notes": NOTES, "share": True, "ai": "claude"})
    client.patch("/api/taste", json={"share": False})

    client.patch("/api/settings", json={"default_ai": "codex"})
    client.patch("/api/settings", json={"default_ai": "claude"})

    assert (get(client)["sharing"], get(client)["shared_with"]) == (False, None)


def test_switching_back_to_the_ai_the_user_agreed_to_resumes_sharing(opened):
    _, client = opened
    client.put("/api/taste/notes", json={"notes": NOTES, "share": True, "ai": "claude"})
    client.patch("/api/settings", json={"default_ai": "codex"})
    client.patch("/api/settings", json={"default_ai": "claude"})

    assert (get(client)["sharing"], get(client)["shared_with"]) == (True, "claude")


def test_erase_deletes_the_notes_and_their_history(opened, settings_dir):
    _, client = opened
    client.put("/api/taste/notes", json={"notes": "Old.", "share": True, "ai": "claude"})
    client.put("/api/taste/notes", json={"notes": NOTES})

    got = client.delete("/api/taste").json()

    assert (got["notes"], got["sharing"], got["shared_with"], got["history"], got["revision"]) == (
        "", False, None, [], None)
    assert not (settings_dir / taste.FILE).exists()


def test_an_own_summary_prompt_that_still_says_most_videos_don_t_need_a_full_watch_is_pointed_out(opened):
    _, client = opened
    assert get(client)["old_prompt"] is False

    client.put("/api/settings/summary-prompt", json={"prompt": "Be honest: most videos don’t need a full watch."})
    assert get(client)["old_prompt"] is True

    client.put("/api/settings/summary-prompt", json={"prompt": "Be brief."})
    assert get(client)["old_prompt"] is False


def test_the_default_summary_prompt_no_longer_says_most_videos_don_t_need_a_full_watch():
    assert "most videos" not in summary.DEFAULT_PROMPT.read_text().lower()


# ── what the AI is sent (fake YouTube, engines and `claude`) ──

from test_line import add, status, wait_for  # noqa: E402
from test_summary import EARLY, ID, NAMES, REST, asked  # noqa: E402

MATCHED = json.dumps({"worth_it": EARLY | {"fit": "matched", "if": None}})


@pytest.fixture
def steps():
    return None  # the real steps


def written(client) -> dict:
    return client.get(f"/api/episodes/{ID}/summary").json()["summary"]


def test_shared_notes_go_only_to_the_worth_it_job_as_quoted_data_and_never_to_the_rest_or_a_chat(opened, claude):
    _, client = opened
    revision = client.put("/api/taste/notes", json={"notes": NOTES, "share": True, "ai": "claude"}).json()["revision"]
    claude.set(answers=[NAMES, MATCHED, REST])
    add(client, ID)
    wait_for(lambda: status(client, ID)["status"] == "ready")

    [_, first, rest] = asked(claude)
    assert f"{summary.TASTE_NOTES}\n{json.dumps(NOTES)}\n\n{summary.WORTH_IT_ASK}" in first
    assert first.endswith(summary.WORTH_IT_ASK)
    assert NOTES not in rest and "Taste notes" not in rest
    worth_it = written(client)["worth_it"]
    assert (worth_it["taste"], worth_it["fit"], worth_it["for_you"]) == (revision, "matched", True)
    assert NOTES not in json.dumps(written(client))  # the verdict keeps the revision, never the notes

    claude.set()
    claude.forget()
    client.post(f"/api/episodes/{ID}/chats", json={"text": "Who is the guest?"})
    wait_for(lambda: claude.got())
    assert NOTES not in json.dumps(claude.runs()) and NOTES not in json.dumps(claude.got())


@pytest.mark.parametrize("how", ["paused", "another AI"])
def test_paused_notes_or_notes_agreed_for_another_ai_are_not_sent(opened, claude, how):
    _, client = opened
    if how == "paused":
        client.put("/api/taste/notes", json={"notes": NOTES, "share": True, "ai": "claude"})
        client.patch("/api/taste", json={"share": False})
    else:
        client.patch("/api/settings", json={"default_ai": "codex"})
        client.put("/api/taste/notes", json={"notes": NOTES, "share": True, "ai": "codex"})  # agreed for Codex
        client.patch("/api/settings", json={"default_ai": "claude"})
    claude.set(answers=[NAMES, json.dumps({"worth_it": EARLY}), REST])
    add(client, ID)
    wait_for(lambda: status(client, ID)["status"] == "ready")

    [_, first, _] = asked(claude)
    assert NOTES not in first and summary.TASTE_NOTES not in first
    assert (written(client)["worth_it"]["taste"], written(client)["worth_it"]["for_you"]) == (None, False)


@pytest.mark.parametrize("meanwhile", ["switch to Codex", "Pause", "Erase"])
def test_notes_stopped_while_the_worth_it_job_runs_never_reach_its_retry_or_another_ai(
        start_server, claude, codex, monkeypatch, meanwhile):
    monkeypatch.setenv("MULL_SUMMARY_SECONDS", "2")  # 10 min, sped up
    claude.set(answers=[NAMES, {"hold": True}, json.dumps({"worth_it": EARLY}), REST])
    codex.set(answer=REST)
    app, base = start_server()
    with httpx.Client(base_url=base) as client:
        client.get(f"/open?code={app.state.codes.new()}")
        client.put("/api/taste/notes", json={"notes": NOTES, "share": True, "ai": "claude"})
        add(client, ID)
        wait_for(lambda: any(NOTES in text for text in asked(claude)))  # the first try has them, and hangs
        if meanwhile == "switch to Codex":
            client.patch("/api/settings", json={"default_ai": "codex"})
            assert get(client)["sharing"] is False  # Settings: paused because the Default AI is now Codex
        elif meanwhile == "Pause":
            client.patch("/api/taste", json={"share": False})
        else:
            client.delete("/api/taste")
        wait_for(lambda: status(client, ID)["status"] in ("ready", "failed"), seconds=15)

        assert NOTES not in json.dumps(codex.log())
        assert status(client, ID)["status"] == "ready"
        [_, first, retry, *_] = asked(claude)  # the retry stays with the AI the job started with
        assert NOTES in first and NOTES not in retry and summary.TASTE_NOTES not in retry
        assert (written(client)["worth_it"]["taste"], written(client)["worth_it"]["for_you"]) == (None, False)


# ── the onboarding chat: up to 4 questions, then a draft the user edits before anything is saved ──

TURNS = [{"question": taste.FIRST_QUESTION, "answer": "A debate about AI forecasts. I took the long way home."}]


def test_the_chat_opens_with_the_first_question_without_asking_the_ai(opened, claude):
    _, client = opened

    assert client.post("/api/taste/talk", json={"turns": []}).json() == {"question": taste.FIRST_QUESTION}
    assert claude.runs() == []


def test_the_default_ai_asks_the_next_question_seeing_only_this_conversation(opened, claude, settings_dir):
    _, client = opened
    claude.set(answer=json.dumps({"question": "The predictions, or hearing someone push back?"}))

    got = client.post("/api/taste/talk", json={"turns": TURNS, "ai": "claude"}).json()

    assert got == {"question": "The predictions, or hearing someone push back?"}
    [run] = claude.runs()
    assert run["prompt"] == taste.TALK_INSTRUCTIONS
    [said] = [m["message"]["content"] for m in claude.got() if m["type"] == "user"]
    assert said == taste.talk_text(TURNS, review=False)
    assert "A debate about AI forecasts" in said and "Questions left: 3" in said
    assert not (settings_dir / taste.FILE).exists()  # nothing is saved until the user approves the notes


def test_after_4_questions_or_review_notes_the_ai_writes_a_first_person_draft(opened, claude):
    _, client = opened
    claude.set(answer=json.dumps({"notes": "I'll take the long way home for a good AI debate."}))
    four = TURNS + [{"question": f"Question {n}?", "answer": f"Answer {n}."} for n in (2, 3, 4)]

    assert client.post("/api/taste/talk", json={"turns": four, "ai": "claude"}).json() == {
        "notes": "I'll take the long way home for a good AI debate."}
    assert client.post("/api/taste/talk", json={"turns": TURNS, "review": True, "ai": "claude"}).json()["notes"]
    said = [m["message"]["content"] for m in claude.got() if m["type"] == "user"]
    assert all("Write the notes now." in text for text in said)


def test_a_question_when_the_notes_were_asked_for_is_not_a_draft(opened, claude):
    _, client = opened
    claude.set(answer=json.dumps({"question": "One more?"}))

    response = client.post("/api/taste/talk", json={"turns": TURNS, "review": True, "ai": "claude"})

    assert response.status_code == 502 and response.json()["detail"]


def test_review_notes_with_every_question_skipped_is_an_empty_draft_without_asking_the_ai(opened, claude):
    _, client = opened
    skipped = [{"question": taste.FIRST_QUESTION, "answer": None}]

    assert client.post("/api/taste/talk", json={"turns": skipped, "review": True}).json() == {"notes": ""}
    assert claude.runs() == []


def test_a_skipped_question_is_marked_skipped(opened, claude):
    _, client = opened
    claude.set(answer=json.dumps({"question": "How do you listen?"}))

    client.post("/api/taste/talk", json={"turns": [{"question": taste.FIRST_QUESTION, "answer": None}], "ai": "claude"})

    [said] = [m["message"]["content"] for m in claude.got() if m["type"] == "user"]
    assert "(skipped)" in said


def test_the_chat_works_with_codex_as_the_default_ai(opened, claude, codex):
    _, client = opened
    client.patch("/api/settings", json={"default_ai": "codex"})
    codex.set(answer=json.dumps({"question": "What would you happily skip?"}))

    assert client.post("/api/taste/talk", json={"turns": TURNS, "ai": "codex"}).json() == {"question": "What would you happily skip?"}
    [start] = codex.got("thread/start")
    assert start["params"]["developerInstructions"] == taste.TALK_INSTRUCTIONS
    assert claude.runs() == []


def test_signed_out_the_chat_says_so_and_nothing_is_lost(opened, claude):
    _, client = opened
    claude.set(signed_out=True)

    response = client.post("/api/taste/talk", json={"turns": TURNS, "ai": "claude"})

    assert response.status_code == 409 and "signed in" in response.json()["detail"]


def test_a_turn_goes_only_to_the_ai_named_on_screen_and_is_refused_after_a_switch(opened, claude, codex):
    # Seen in #96's verify: the chat named Claude, the Default AI was switched in a second window, and the next reply
    # went to Codex.
    _, client = opened
    client.patch("/api/settings", json={"default_ai": "codex"})

    response = client.post("/api/taste/talk", json={"turns": TURNS, "ai": "claude"})

    assert response.status_code == 409 and "Codex" in response.json()["detail"]
    assert codex.runs() == [] and claude.runs() == []
