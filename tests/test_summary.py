"""The Summary (spec §6.6): the Default AI writes 7 parts; the app checks every time link, quote and URL."""

import json

import httpx
import pytest

from mull import links
from mull.summary import BadOutput, NoPartsLeft, brief, checked, checked_worth_it, markdown, worth_it_shown


def line(speaker, start, text):
    return {"speaker": speaker, "start": start, "end": start + 30, "text": text, "words": []}


TRANSCRIPT = {
    "speakers": [{"id": "S1", "name": "Dwarkesh Patel", "role": "host", "confirmed": False},
                 {"id": "S2", "name": "Paul Christiano", "role": "guest", "confirmed": False}],
    "lines": [
        line("S1", 0.0, "So walk me through it."),
        line("S2", 372.0, "Honestly, I think it looks pretty boring. Nobody has to break a rule."),
        line("S1", 1120.0, "And then what?"),
        line("S2", 1142.0, "We hand them the keys, one reasonable decision at a time.") | {"end": 1442.0},  # 24 min in all
    ],
}
# What the engine heard before clean-up: "um" is still in it.
RAW = {"segments": [{"words": [{"word": w, "start": 0, "end": 0} for w in (
    "So walk me through it. Honestly, I, I think it looks pretty boring. Nobody has to break a rule. "
    "And then what? We hand them the, um, keys, one reasonable decision at a time.").split()]}]}
DESCRIPTION = "Paul's lab: https://alignment.org/ and his essay https://example.com/failure."


def good(**changes) -> dict:
    reply = {
        "theme": "AI goes wrong by a slow handover, not one dramatic moment.",
        "key_points": [{"text": "A takeover would look boring at first.", "at": "00:06:12"},
                       {"text": "We hand AIs the keys step by step.", "at": "00:19:02"},
                       {"text": "No rule has to be broken.", "at": "00:06:12"},
                       {"text": "Each step looks reasonable.", "at": "00:19:02"}],
        "topics": [{"at": "00:00:00", "title": "Intro", "gist": "How it starts."},
                   {"at": "00:18:40", "title": "The handover", "gist": "One reasonable step at a time."}],
        "guests": [{"speaker": "S2", "name": "Paul Christiano", "bio": "AI safety researcher."}],
        "mentioned": [{"name": "Alignment Research Center", "kind": "His work", "note": "The lab he founded",
                       "url": "https://alignment.org/", "at": "00:06:12", "own_work": True}],
        "quotes": [{"text": "Nobody has to break a rule.", "at": "00:06:12"},
                   {"text": "And then what?", "at": "00:18:40"},
                   {"text": "So walk me through it.", "at": "00:00:00"}],
        "starters": ["Why would a takeover look boring?", "What are the keys?", "What should labs do?"],
        "worth_it": WORTH_IT,
    }
    return reply | changes


WORTH_IT = {"tldr": [{"text": "AI takes over by a slow handover.", "at": "00:19:02"},
                     {"text": "No rule gets broken.", "at": "00:06:12"},
                     {"text": "Each step looks reasonable.", "at": "00:19:02"}],
            "for": "People who wonder how AI could go wrong",
            "parts": [{"from": "00:06:12", "to": "00:18:40", "why": "The boring takeover, step by step"}],
            "verdict": "best_part", "reason": "The middle has the whole argument.",
            "if": "Worth it in full if you like a slow argument.", "fit": "unknown"}


def worth_it(**changes) -> dict:
    return good(worth_it=WORTH_IT | changes)


def check(reply, description=DESCRIPTION):
    text = reply if isinstance(reply, str) else json.dumps(reply)
    return checked(text, TRANSCRIPT, RAW, description)


def test_a_good_reply_becomes_the_7_parts_with_each_time_link_on_a_real_line():
    summary = check(good())

    assert summary["theme"] == "AI goes wrong by a slow handover, not one dramatic moment."
    assert [(k["text"], k["time"], k["speaker_id"]) for k in summary["key_points"]][:2] == [
        ("A takeover would look boring at first.", 372.0, "S2"), ("We hand AIs the keys step by step.", 1142.0, "S2")]
    assert [(t["start"], t["end"], t["title"], t["gist"]) for t in summary["topics"]] == [
        (0.0, 1120.0, "Intro", "How it starts."), (1120.0, 1442.0, "The handover", "One reasonable step at a time.")]
    assert summary["guests"] == [{"speaker_id": "S2", "name": "Paul Christiano", "bio": "AI safety researcher."}]
    assert summary["quotes"][0] == {"text": "Nobody has to break a rule.", "time": 372.0, "speaker_id": "S2"}
    assert summary["starters"] == ["Why would a takeover look boring?", "What are the keys?", "What should labs do?"]


def test_worth_it_comes_first_with_a_tldr_who_it_s_for_its_parts_on_real_lines_and_a_verdict():
    summary = check(good())

    assert summary["worth_it"] == {
        "tldr": ["AI takes over by a slow handover.", "No rule gets broken.", "Each step looks reasonable."],
        "for": "People who wonder how AI could go wrong",
        "parts": [{"start": 372.0, "end": 1142.0, "why": "The boring takeover, step by step"}],
        "verdict": "best_part", "reason": "The middle has the whole argument.",
        "if": "Worth it in full if you like a slow argument.", "fit": "unknown", "taste": None}
    assert list(summary)[0] == "worth_it"


def test_summary_md_starts_with_worth_it():
    md = markdown(check(good()), TRANSCRIPT, {"id": "abc", "title": "The handover"})

    assert md.index("## Worth it?") < md.index("## Theme")
    assert "**Watch the best part.** The middle has the whole argument." in md
    assert "- AI takes over by a slow handover." in md
    assert "**Who it's for:** People who wonder how AI could go wrong" in md
    assert "Worth it in full if you like a slow argument." in md
    assert ("- [00:06:12](https://www.youtube.com/watch?v=abc&t=372s)–00:19:02 "
            "The boring takeover, step by step") in md


def test_worth_it_keeps_at_most_3_tldr_lines_and_a_tldr_verdict_has_no_parts():
    summary = check(worth_it(tldr=[{"text": t, "at": "00:00:00"} for t in ("One.", "Two.", "Three.", "Four.")],
                             verdict="tldr"))

    assert summary["worth_it"]["tldr"] == ["One.", "Two.", "Three."]
    assert summary["worth_it"]["parts"] == []
    assert summary["worth_it"]["verdict"] == "tldr"


def test_up_to_3_parts_are_each_whole_lines_in_order_and_mull_adds_up_their_time():
    parts = [{"from": "00:00:00", "to": "00:00:00", "why": "The setup"},
             {"from": "00:06:12", "to": "00:06:12", "why": "Boring is the point"},
             {"from": "00:19:02", "to": "00:19:02", "why": "The keys"}]
    summary = check(worth_it(parts=parts))

    assert summary["worth_it"]["parts"] == [{"start": 0.0, "end": 30.0, "why": "The setup"},
                                            {"start": 372.0, "end": 402.0, "why": "Boring is the point"},
                                            {"start": 1142.0, "end": 1442.0, "why": "The keys"}]
    assert brief(summary) | {"tldr": None} == {
        "verdict": "best_part", "tldr": None, "best_at": 0.0, "parts": 3, "total": 360.0,
        "reason": "The middle has the whole argument.", "if": "Worth it in full if you like a slow argument.",
        "for_you": False}


def test_a_full_verdict_may_have_no_parts_and_has_nothing_to_add_up():
    summary = check(worth_it(verdict="full", parts=[]))

    assert brief(summary)["parts"] == 0 and brief(summary)["total"] == 0 and brief(summary)["best_at"] is None


def test_an_older_summary_s_one_best_part_still_reads_as_one_range():
    old = {"worth_it": {"tldr": ["Old."], "for": "Anyone", "verdict": "best_part", "reason": "Because.",
                        "best_part": {"start": 372.0, "end": 1142.0, "why": "The middle"}}}

    assert brief(old) == {"verdict": "best_part", "tldr": ["Old."], "best_at": 372.0, "parts": 1, "total": 770.0,
                          "reason": "Because.", "if": None, "for_you": False}
    assert worth_it_shown(old["worth_it"])["parts"] == [{"start": 372.0, "end": 1142.0, "why": "The middle"}]
    assert worth_it_shown(old["worth_it"])["for_you"] is False


def test_with_no_taste_notes_the_fit_is_unknown_and_never_for_you():
    summary = check(worth_it(fit="matched"))

    assert summary["worth_it"]["fit"] == "unknown"
    assert brief(summary)["for_you"] is False


@pytest.mark.parametrize("fit", ["matched", "mixed"])
def test_a_verdict_shaped_by_taste_notes_is_for_you(fit):
    made = checked_worth_it(json.dumps({"worth_it": WORTH_IT | {"fit": fit}}), TRANSCRIPT, taste="rev-1")

    assert made["taste"] == "rev-1" and made["fit"] == fit
    assert brief({"worth_it": made})["for_you"] is True
    assert worth_it_shown(made)["for_you"] is True


def test_with_notes_that_don_t_cover_it_the_verdict_isn_t_for_you():
    made = checked_worth_it(json.dumps({"worth_it": WORTH_IT | {"fit": "unknown"}}), TRANSCRIPT, taste="rev-1")

    assert brief({"worth_it": made})["for_you"] is False


@pytest.mark.parametrize("parts", ["missing", None, []])
def test_a_full_verdict_may_leave_its_parts_out(parts):
    given = {k: v for k, v in WORTH_IT.items() if k != "parts"} | {"verdict": "full"}
    summary = check(good(worth_it=given if parts == "missing" else given | {"parts": parts}))

    assert (summary["worth_it"]["verdict"], summary["worth_it"]["parts"]) == ("full", [])


def test_a_matched_verdict_needs_no_worth_it_if():
    made = checked_worth_it(json.dumps({"worth_it": WORTH_IT | {"fit": "matched", "if": None}}), TRANSCRIPT,
                            taste="rev-1")

    assert made["if"] is None


@pytest.mark.parametrize("reply", [
    {k: v for k, v in good().items() if k != "worth_it"},
    worth_it(verdict="maybe"),  # not one of the three
    worth_it(verdict="best_part", parts=[]),  # "Watch the best part" with no part
    worth_it(parts=None),
    worth_it(parts=[{"from": "00:06:12", "to": "03:00:00", "why": "…"}]),  # a time outside the Episode
    worth_it(parts=[{"from": "00:18:40", "to": "00:06:12", "why": "…"}]),  # ends before it starts
    worth_it(parts=[{"from": "00:06:12", "to": "00:06:12", "why": ""}]),  # no reason
    worth_it(parts=[{"from": "00:06:12", "to": "00:19:02", "why": "A"},  # overlap
                    {"from": "00:18:40", "to": "00:19:02", "why": "B"}]),
    worth_it(parts=[{"from": "00:19:02", "to": "00:19:02", "why": "A"},  # out of order
                    {"from": "00:06:12", "to": "00:06:12", "why": "B"}]),
    worth_it(fit="unknown", **{"if": None}),  # an unknown fit needs a Worth it if…
    worth_it(verdict="full", parts=[], fit="unknown", **{"if": None}),  # the full watch too
    worth_it(parts=[{"from": t, "to": t, "why": "…"} for t in ("00:00:00", "00:06:12", "00:18:40", "00:19:02")]),  # 4
    worth_it(tldr=[]),
    worth_it(reason=""),
    worth_it(**{"for": ""}),
])
def test_a_worth_it_with_a_bad_verdict_part_or_fit_is_bad_output(reply):
    with pytest.raises(BadOutput):
        check(reply)


@pytest.mark.parametrize("worth", [WORTH_IT | {"fit": "mixed", "if": ""}, WORTH_IT | {"fit": "maybe"}])
def test_with_notes_a_mixed_fit_needs_a_worth_it_if_and_a_fit_must_be_one_of_three(worth):
    with pytest.raises(BadOutput):
        checked_worth_it(json.dumps({"worth_it": worth}), TRANSCRIPT, taste="rev-1")


@pytest.mark.parametrize("reply", [
    "Sorry, I can't do that.",
    good(theme=""),
    good(key_points=[]),
    good(key_points=good()["key_points"][:3]),  # fewer than 4 Key points
    good(quotes=good()["quotes"][:2]),  # fewer than 3 Best quotes
    good(starters=["What is it about?", "Who is the guest?"]),  # fewer than 3 Starter questions
    good(starters=["What is it about?", "", "Who is the guest?"]),
    {k: v for k, v in good().items() if k != "starters"},
    good(topics="Intro, then the handover"),
    {k: v for k, v in good().items() if k != "mentioned"},
    good(key_points=[{"text": "Said at a time nobody spoke.", "at": "03:00:00"}]),
])
def test_a_broken_reply_or_a_time_link_that_points_at_nothing_is_bad_output(reply):
    with pytest.raises(BadOutput):
        check(reply)


def test_a_best_quote_is_kept_only_if_it_was_said_word_for_word_and_is_saved_as_said_before_clean_up():
    summary = check(good(quotes=[
        {"text": "Nobody has to break a rule.", "at": "00:06:12"},
        {"text": "Nobody needs to break any rule.", "at": "00:06:12"},  # reworded
        {"text": "We hand them the keys, one reasonable decision at a time.", "at": "00:19:02"},  # "um" cleaned out
        {"text": "And then what?", "at": "01:00:00"},  # said, at another time: the time is put right
    ]))

    assert [(q["text"], q["time"]) for q in summary["quotes"]] == [
        ("Nobody has to break a rule.", 372.0),
        ("We hand them the, um, keys, one reasonable decision at a time.", 1142.0),  # the raw words, "um" and all
        ("And then what?", 1120.0)]


def test_a_best_quote_is_saved_as_said_and_runs_at_most_3_sentences():
    summary = check(good(quotes=[
        {"text": "nobody has to break a rule", "at": "00:06:12"},  # the AI's own case and punctuation
        {"text": "Honestly, I think it looks pretty boring. Nobody has to break a rule.", "at": "00:06:12"},
        {"text": "So walk me through it. Honestly, I think it looks pretty boring. Nobody has to break a rule. "
                 "And then what?", "at": "00:00:00"},  # 4 sentences: too long
        {"text": "And then what?", "at": "00:18:40"},
    ]))

    assert [q["text"] for q in summary["quotes"]] == [
        "Nobody has to break a rule.", "Honestly, I, I think it looks pretty boring. Nobody has to break a rule.",
        "And then what?"]


def test_a_mentioned_url_is_kept_only_if_it_is_in_the_youtube_description():
    summary = check(good(mentioned=[
        {"name": "What failure looks like", "kind": "Essay", "url": "https://example.com/failure", "at": None},
        {"name": "Alignment Research Center", "kind": "His work", "url": "https://alignment.org", "own_work": True},
        {"name": "RLHF paper", "kind": "Paper", "url": "https://arxiv.org/abs/1706.03741", "at": "00:19:02"},
    ]))

    assert [(m["name"], m["url"], m["time"]) for m in summary["mentioned"]] == [
        ("Alignment Research Center", "https://alignment.org/", None),  # the guest's own work first
        ("What failure looks like", "https://example.com/failure", None),
        ("RLHF paper", None, 1142.0),  # only said: plain text with ▶
    ]


def test_a_mentioned_url_is_saved_as_the_description_writes_it():
    summary = check(good(mentioned=[{"name": "ARC", "kind": "His work", "url": "http://ALIGNMENT.org", "own_work": True}]),
                    description="See https://alignment.org/ for more.")

    assert summary["mentioned"][0]["url"] == "https://alignment.org/"


def test_guest_bio_is_empty_when_there_is_no_guest_and_never_holds_the_host():
    summary = check(good(guests=[{"speaker": "S1", "name": "Dwarkesh Patel", "bio": "Hosts the show."}]))

    assert summary["guests"] == []


def test_the_ai_finds_ad_breaks_and_nothing_linked_inside_one_ends_up_in_the_summary():
    summary = check(good(
        ad_breaks=[{"from": "00:18:40", "to": "00:18:40"}],  # "And then what?" is an ad read, say
        worth_it=WORTH_IT | {"parts": [{"from": "00:06:12", "to": "00:06:12", "why": "Before the ad"}]},
        key_points=good()["key_points"] + [{"text": "Something from the ad.", "at": "00:18:40"}],
        topics=[{"at": "00:00:00", "title": "Intro", "gist": None}, {"at": "00:18:40", "title": "Handover", "gist": None}],
        mentioned=[{"name": "AG1", "kind": "Product", "at": "00:18:40"}, {"name": "ARC", "kind": "His work", "at": None}],
        quotes=good()["quotes"] + [{"text": "Honestly, I think it looks pretty boring.", "at": "00:06:12"}],
    ))

    assert summary["ad_breaks"] == [{"start": 1120.0, "end": 1142.0}]
    assert "Something from the ad." not in [k["text"] for k in summary["key_points"]]
    assert [m["name"] for m in summary["mentioned"]] == ["ARC"]
    assert 1120.0 not in [q["time"] for q in summary["quotes"]]
    assert [(t["title"], t["start"]) for t in summary["topics"]] == [("Intro", 0.0), ("Handover", 1142.0)]


def test_an_ad_break_the_user_said_is_not_an_ad_stays_normal_talk():
    summary = checked(json.dumps(good(ad_breaks=[{"from": "00:18:40", "to": "00:18:40"}])), TRANSCRIPT, RAW,
                      DESCRIPTION, not_ads=[{"start": 1120.0, "end": 1150.0}])

    assert summary["ad_breaks"] == []
    assert "And then what?" in [q["text"] for q in summary["quotes"]]


def test_fewer_than_3_best_quotes_left_after_the_checks_is_bad_output():
    with pytest.raises(BadOutput):
        check(good(ad_breaks=[{"from": "00:18:40", "to": "00:18:40"}],
                   worth_it=WORTH_IT | {"parts": [{"from": "00:06:12", "to": "00:06:12", "why": "Before the ad"}]},
                   quotes=[{"text": "And then what?", "at": "00:18:40"},  # in the Ad break
                           {"text": "Nobody has to break a rule.", "at": "00:06:12"},
                           {"text": "So walk me through it.", "at": "00:00:00"},
                           {"text": "Nobody needs to break any rule.", "at": "00:06:12"}]))  # never said


# ── through the running app (fake YouTube, engines and `claude`) ──

from test_line import add, status, wait_for  # noqa: E402

ID = "1bR0gtecoHU"
NAMES = json.dumps({"speakers": [{"id": "S1", "name": "Jason Calacanis", "role": "host"},
                                 {"id": "S2", "name": "Ali Ghodsi", "role": "guest"}]})
# The fake Episode's Transcript is two lines: S1 "Welcome back." at 0:00, S2 "Today we talk." at 0:02.
SUMMARY = json.dumps({
    "theme": "Databricks' CEO on where AI is going.",
    "key_points": [{"text": "The show opens.", "at": "00:00:00"}, {"text": "They are back.", "at": "00:00:00"},
                   {"text": "There is a topic.", "at": "00:00:02"}, {"text": "They will talk.", "at": "00:00:02"}],
    "topics": [{"at": "00:00:00", "title": "Hello", "gist": "They say hello."}],
    "guests": [{"speaker": "S2", "name": "Ali Ghodsi", "bio": "Runs Databricks."}],
    "mentioned": [{"name": "Databricks", "kind": "His work", "note": "His company", "url": "https://databricks.com",
                   "at": "00:00:02", "own_work": True}],
    "quotes": [{"text": "Today we talk.", "at": "00:00:02"}, {"text": "Today we talk.", "at": "00:00:02"},
               {"text": "We never said this.", "at": "00:00:00"}, {"text": "Welcome back.", "at": "00:00:00"},
               {"text": "we talk", "at": "00:00:02"}],
    "starters": ["Who is Ali Ghodsi?", "Is AGI already here?", "What does Databricks do?"],
    "worth_it": {"tldr": [{"text": "Databricks' CEO says AGI is here.", "at": "00:00:02"}], "for": "People who follow AI companies",
                 "parts": [], "verdict": "tldr", "reason": "It is short and the TL;DR says it all.",
                 "if": "Worth it if you want to hear him say it.", "fit": "unknown"},
})
EVERY_JOB = json.dumps(json.loads(NAMES) | json.loads(SUMMARY))  # one answer that does for the names and the Summary


@pytest.fixture
def steps():
    return None  # the real steps


def the_folder(episode_folder):
    [folder] = episode_folder.glob("*/*/")
    return folder


def summary(client):
    return client.get(f"/api/episodes/{ID}/summary").json()["summary"]


def test_after_the_names_the_ai_writes_the_summary_and_it_is_saved_as_json_and_markdown(
        opened, claude, episode_folder):
    _, client = opened
    claude.set(answers=[NAMES, SUMMARY])
    add(client, ID)

    wait_for(lambda: status(client, ID)["status"] == "ready")

    assert status(client, ID)["steps_done"][-2:] == ["names", "summary"]
    shown = summary(client)
    assert shown["theme"] == "Databricks' CEO on where AI is going."
    assert shown["quotes"][0] == {"text": "Today we talk.", "time": 2.5, "speaker_id": "S2", "speaker": "Ali Ghodsi"}
    assert len(shown["quotes"]) == 3  # the same quote twice counts once; one never said is dropped
    assert shown["guests"] == [{"speaker_id": "S2", "name": "Ali Ghodsi", "bio": "Runs Databricks."}]
    [_, _, asked] = [m["message"]["content"] for m in claude.got() if m["type"] == "user"]
    assert "[00:00:02] S2: Today we talk." in asked and "S2 = Ali Ghodsi (guest)" in asked
    folder = the_folder(episode_folder)
    assert json.loads((folder / "summary.json").read_text())["theme"] == shown["theme"]
    md = (folder / "summary.md").read_text()
    assert "Databricks' CEO on where AI is going." in md
    assert f"“Today we talk.” — Ali Ghodsi [00:00:02](https://www.youtube.com/watch?v={ID}&t=2s)" in md


def test_a_rename_shows_in_the_summary(opened, claude, episode_folder):
    _, client = opened
    claude.set(answers=[NAMES, SUMMARY])
    add(client, ID)
    wait_for(lambda: status(client, ID)["status"] == "ready")

    client.post(f"/api/episodes/{ID}/speakers", json={"names": {"S2": "Ali G."}})

    assert summary(client)["quotes"][0]["speaker"] == "Ali G."
    assert summary(client)["guests"][0]["name"] == "Ali G."
    assert "— Ali G. [00:00:02]" in (the_folder(episode_folder) / "summary.md").read_text()


def test_bad_output_is_retried_once_without_a_word(opened, claude):
    _, client = opened
    claude.set(answers=[NAMES, "Here is your summary!", SUMMARY])
    add(client, ID)

    wait_for(lambda: status(client, ID)["status"] == "ready")

    assert summary(client)["theme"] == "Databricks' CEO on where AI is going."


def test_bad_output_twice_says_the_summary_didnt_come_out_right_with_retry(opened, claude):
    _, client = opened
    claude.set(answers=[NAMES, "Here is your summary!", "{}"])
    add(client, ID)

    wait_for(lambda: status(client, ID)["status"] == "failed")

    episode = status(client, ID)
    assert (episode["step"], episode["error"]["message"]) == ("summary", "The Summary didn't come out right.")
    assert "Here is your summary!" in episode["error"]["details"]
    assert summary(client) is None

    claude.set(answer=SUMMARY)
    client.post(f"/api/episodes/{ID}/retry")
    wait_for(lambda: status(client, ID)["status"] == "ready")
    assert summary(client)["theme"] == "Databricks' CEO on where AI is going."


def test_an_ai_that_crashes_twice_says_so_not_that_the_summary_came_out_wrong(opened, claude):
    _, client = opened
    claude.set(answers=[NAMES, {"crash": True}])
    add(client, ID)

    wait_for(lambda: status(client, ID)["status"] == "failed")

    error = status(client, ID)["error"]
    assert (error["message"], error["advice"]) == ("Claude stopped before the Summary was done.",
                                                   "Press Retry to write it again.")
    assert "Segmentation fault" in error["details"]


def test_an_ai_that_takes_too_long_twice_says_so(start_server, claude, monkeypatch):
    monkeypatch.setenv("MULL_SUMMARY_SECONDS", "0.5")  # 10 min, sped up
    claude.set(answers=[NAMES, {"seconds": 3}])
    app, base = start_server()
    with httpx.Client(base_url=base) as client:
        client.get(f"/open?code={app.state.codes.new()}")
        add(client, ID)

        wait_for(lambda: status(client, ID)["status"] == "failed", seconds=15)

        error = status(client, ID)["error"]
        assert error["message"] == "Claude took too long to write the Summary."


def test_the_prompt_in_application_support_is_used_instead_of_the_default(opened, claude, settings_dir):
    _, client = opened
    (settings_dir / "summary-prompt.md").write_text("Write like a pirate.")
    claude.set(answers=[NAMES, SUMMARY])
    add(client, ID)

    wait_for(lambda: status(client, ID)["status"] == "ready")

    prompt = claude.runs()[-1]["prompt"]
    assert prompt.startswith("Write like a pirate.")
    assert '"key_points"' in prompt  # the parts never change


def test_signed_out_the_names_and_summary_wait_and_carry_on_by_themselves_once_signed_in(opened, claude):
    _, client = opened
    claude.set(signed_out=True)
    add(client, ID)

    wait_for(lambda: status(client, ID)["status"] == "waiting_ai")
    episode = status(client, ID)
    assert (episode["step"], episode["waiting_for_ai"]["reason"]) == ("names", "signed_out")
    assert client.get(f"/api/episodes/{ID}/transcript").json()["done"]  # the Transcript is made anyway

    claude.set(answers=[NAMES, SUMMARY])
    claude.forget()
    assert client.get("/api/claude/sign-in").json()["signed_in"] is True  # as when the window gets focus

    wait_for(lambda: status(client, ID)["status"] == "ready")
    assert summary(client)["guests"][0]["name"] == "Ali Ghodsi"


def test_at_its_usage_limit_the_summary_waits_until_the_limit_lifts(opened, claude):
    _, client = opened
    claude.set(answers=[NAMES, {"usage_limit": 4102444800}])  # it lifts in 2100
    add(client, ID)

    wait_for(lambda: status(client, ID)["status"] == "waiting_ai")

    episode = status(client, ID)
    assert episode["step"] == "summary"
    assert episode["waiting_for_ai"]["reason"] == "usage_limit"
    assert episode["waiting_for_ai"]["resets_at"] == 4102444800


def rewrite(client, theme, claude):
    claude.set(answer=json.dumps(json.loads(SUMMARY) | {"theme": theme}))
    assert client.post(f"/api/episodes/{ID}/summary/rewrite").status_code == 200
    wait_for(lambda: status(client, ID)["status"] == "ready" and summary(client)["theme"] == theme)


def test_rewrite_keeps_3_versions_and_a_4th_deletes_the_oldest(opened, claude, episode_folder):
    _, client = opened
    claude.set(answers=[NAMES, json.dumps(json.loads(SUMMARY) | {"theme": "First."})])
    add(client, ID)
    wait_for(lambda: status(client, ID)["status"] == "ready")

    for theme in ("Second.", "Third.", "Fourth."):
        rewrite(client, theme, claude)

    older = client.get(f"/api/episodes/{ID}/summary").json()["older"]
    assert [o["theme"] for o in older] == ["Third.", "Second."]
    assert len(list((the_folder(episode_folder) / "old-summaries").glob("*.json"))) == 2


def test_picking_an_older_version_makes_it_the_current_one(opened, claude, episode_folder):
    _, client = opened
    claude.set(answers=[NAMES, json.dumps(json.loads(SUMMARY) | {"theme": "First.", "starters": ["A?", "B?", "C?"]})])
    add(client, ID)
    wait_for(lambda: status(client, ID)["status"] == "ready")
    rewrite(client, "Second.", claude)
    [first] = client.get(f"/api/episodes/{ID}/summary").json()["older"]

    switched = client.post(f"/api/episodes/{ID}/summary/switch", json={"version": first["version"]})

    assert switched.status_code == 200
    now = client.get(f"/api/episodes/{ID}/summary").json()
    assert (now["summary"]["theme"], now["summary"]["starters"]) == ("First.", ["A?", "B?", "C?"])
    assert [o["theme"] for o in now["older"]] == ["Second."]
    assert "First." in (the_folder(episode_folder) / "summary.md").read_text()


def card(client):
    [found] = [e for e in client.get("/api/episodes").json()["episodes"] if e["id"] == ID]
    return found


def test_home_s_card_has_the_current_summary_s_verdict_and_tldr(opened, claude, episode_folder):
    _, client = opened
    claude.set(answers=[NAMES, SUMMARY])
    add(client, ID)
    wait_for(lambda: status(client, ID)["status"] == "ready")
    assert card(client)["worth_it"] == {"verdict": "tldr", "tldr": ["Databricks' CEO says AGI is here."], "best_at": None,
                                        "parts": 0, "total": 0, "reason": "It is short and the TL;DR says it all.",
                                        "if": "Worth it if you want to hear him say it.", "for_you": False}
    assert summary(client)["worth_it"]["for"] == "People who follow AI companies"

    # With a Best part, the card has where it starts (Home's stamp plays from there).
    best = {"verdict": "best_part", "tldr": [{"text": "Every minute counts.", "at": "00:00:00"}],
            "parts": [{"from": "00:00:02", "to": "00:00:02", "why": "The real talk."}]}
    claude.set(answer=json.dumps(json.loads(SUMMARY) | {"theme": "Second.", "worth_it": json.loads(SUMMARY)["worth_it"] | best}))
    assert client.post(f"/api/episodes/{ID}/summary/rewrite").status_code == 200
    wait_for(lambda: status(client, ID)["status"] == "ready" and summary(client)["theme"] == "Second.")
    assert card(client)["worth_it"]["best_at"] == 2.5  # "Today we talk." starts at its first word
    assert (card(client)["worth_it"]["verdict"], card(client)["worth_it"]["parts"]) == ("best_part", 1)

    # An older version written before Worth it? existed: picking it leaves the card with no verdict.
    [first] = client.get(f"/api/episodes/{ID}/summary").json()["older"]
    path = the_folder(episode_folder) / "old-summaries" / f"{first['version']}.json"
    path.write_text(json.dumps({k: v for k, v in json.loads(path.read_text()).items() if k != "worth_it"}))
    client.post(f"/api/episodes/{ID}/summary/switch", json={"version": first["version"]})
    assert card(client)["worth_it"] is None


# ── Ad breaks (spec §6.6, §8, §9) ──

# The same Summary, with "Welcome back." (0:00) found to be an ad read: everything in it points at 0:02.
AD_SUMMARY = json.dumps(json.loads(SUMMARY) | {
    "key_points": [{"text": f"Point {n}.", "at": "00:00:02"} for n in range(4)],
    "quotes": [{"text": "Today we talk.", "at": "00:00:02"}, {"text": "we talk", "at": "00:00:02"},
               {"text": "Today we", "at": "00:00:02"}],
    "ad_breaks": [{"from": "00:00:00", "to": "00:00:00"}],
})


def test_sponsorblock_hints_go_to_the_ai_and_the_ad_breaks_it_finds_are_saved(opened, claude, sponsorblock):
    _, client = opened
    sponsorblock.segments[ID] = [{"start": 0.0, "end": 2.2, "category": "sponsor"}]
    claude.set(answers=[NAMES, AD_SUMMARY])
    add(client, ID)

    wait_for(lambda: status(client, ID)["status"] == "ready")

    [_, _, asked] = [m["message"]["content"] for m in claude.got() if m["type"] == "user"]
    assert "SponsorBlock" in asked and "[00:00:00]–[00:00:02] sponsor" in asked
    [ad] = summary(client)["ad_breaks"]
    assert ad["start"] == 0.0 and 0 < ad["end"] <= 2.5


def test_not_an_ad_turns_it_back_into_normal_talk_and_sticks_across_a_rewrite(opened, claude, sponsorblock):
    _, client = opened
    claude.set(answers=[NAMES, AD_SUMMARY])
    add(client, ID)
    wait_for(lambda: status(client, ID)["status"] == "ready")

    undone = client.post(f"/api/episodes/{ID}/ad-breaks/not-an-ad", json={"start": 0.0})

    assert undone.status_code == 200 and undone.json()["summary"]["ad_breaks"] == []
    assert summary(client)["ad_breaks"] == []
    claude.set(answer=json.dumps(json.loads(AD_SUMMARY) | {"theme": "Second."}))  # the AI marks it again
    client.post(f"/api/episodes/{ID}/summary/rewrite")
    wait_for(lambda: status(client, ID)["status"] == "ready" and summary(client)["theme"] == "Second.")
    assert summary(client)["ad_breaks"] == []
    asked = [m["message"]["content"] for m in claude.got() if m["type"] == "user"][-1]
    assert "not Ad breaks" in asked and "[00:00:00]" in asked
    assert sponsorblock.asked == [ID, ID]  # fetched again for the Rewrite
    assert client.post(f"/api/episodes/{ID}/ad-breaks/not-an-ad", json={"start": 99.0}).status_code == 404


def test_the_chat_s_system_prompt_marks_the_ad_breaks_so_the_ai_skips_them_unless_asked(opened, claude):
    _, client = opened
    claude.set(answers=[NAMES, AD_SUMMARY])
    add(client, ID)
    wait_for(lambda: status(client, ID)["status"] == "ready")
    claude.set()
    claude.forget()

    client.post(f"/api/episodes/{ID}/chats", json={"text": "Who were the sponsors?"})

    wait_for(lambda: claude.runs())
    prompt = claude.runs()[0]["prompt"]
    assert "[Ad break starts]\n[00:00:00] Jason Calacanis: Welcome back.\n[Ad break ends]\n[00:00:02]" in prompt
    assert "Skip Ad breaks" in prompt


def test_the_chat_s_system_prompt_has_the_summary(opened, claude):
    _, client = opened
    claude.set(answers=[NAMES, SUMMARY])
    add(client, ID)
    wait_for(lambda: status(client, ID)["status"] == "ready")
    claude.set()
    claude.forget()

    client.post(f"/api/episodes/{ID}/chats", json={"text": "Who is the guest?"})

    wait_for(lambda: claude.runs())
    prompt = claude.runs()[0]["prompt"]
    assert "Theme: Databricks' CEO on where AI is going." in prompt
    assert "- [00:00:00] Hello: They say hello." in prompt  # the Topic timeline
    assert "- Ali Ghodsi: Runs Databricks." in prompt
    assert prompt.index("Summary") < prompt.index("Transcript:")


# ── Rewrite and Older versions ──

def test_summary_md_has_the_starter_questions(opened, claude, episode_folder):
    _, client = opened
    claude.set(answers=[NAMES, SUMMARY])
    add(client, ID)
    wait_for(lambda: status(client, ID)["status"] == "ready")

    md = (the_folder(episode_folder) / "summary.md").read_text()

    assert "## Starter questions" in md and "- Is AGI already here?" in md


def test_older_versions_still_work_while_a_rewrite_waits_for_an_ai(opened, claude):
    _, client = opened
    claude.set(answers=[NAMES, json.dumps(json.loads(SUMMARY) | {"theme": "First."})])
    add(client, ID)
    wait_for(lambda: status(client, ID)["status"] == "ready")
    rewrite(client, "Second.", claude)
    claude.set(signed_out=True)
    client.post(f"/api/episodes/{ID}/summary/rewrite")
    wait_for(lambda: status(client, ID)["status"] == "waiting_ai")
    [first] = client.get(f"/api/episodes/{ID}/summary").json()["older"]

    switched = client.post(f"/api/episodes/{ID}/summary/switch", json={"version": first["version"]})

    assert switched.status_code == 200 and switched.json()["summary"]["theme"] == "First."


def test_old_versions_are_trimmed_by_when_they_were_last_current_so_one_just_picked_is_kept(opened, claude):
    _, client = opened
    claude.set(answers=[NAMES, json.dumps(json.loads(SUMMARY) | {"theme": "First."})])
    add(client, ID)
    wait_for(lambda: status(client, ID)["status"] == "ready")
    rewrite(client, "Second.", claude)
    rewrite(client, "Third.", claude)
    oldest = next(o for o in client.get(f"/api/episodes/{ID}/summary").json()["older"] if o["theme"] == "First.")
    client.post(f"/api/episodes/{ID}/summary/switch", json={"version": oldest["version"]})

    rewrite(client, "Fourth.", claude)

    older = client.get(f"/api/episodes/{ID}/summary").json()["older"]
    assert [o["theme"] for o in older] == ["First.", "Third."]  # last current first; "Second." went


def test_a_damaged_older_version_file_is_skipped(tmp_path):
    from mull.summary import older
    (tmp_path / "old-summaries").mkdir()
    (tmp_path / "old-summaries" / "broken.json").write_text(json.dumps({"retired": "2026-12-04T10:00:00", "theme": "x"}))
    (tmp_path / "old-summaries" / "good.json").write_text(json.dumps(
        {"written": "2026-12-03T10:00:00", "ai": "claude", "theme": "An older take."}))

    assert [o["theme"] for o in older(tmp_path)] == ["An older take."]


# ── Worth it? first (ticket 33): its own short AI job before the rest of the Summary ──

EARLY = {"tldr": [{"text": "Ali says AGI is already here.", "at": "00:00:02"}], "for": "AI watchers", "parts": [], "verdict": "full",
         "reason": "Every minute is good.", "if": "Worth it if you follow AI.", "fit": "unknown"}
WORTH_IT_ONLY = json.dumps({"worth_it": EARLY})
REST = json.dumps({k: v for k, v in json.loads(SUMMARY).items() if k != "worth_it"})
SLOW_REST = {"answer": REST, "seconds": 2}  # the rest of the Summary takes a while


def asked(claude) -> list[str]:
    return [m["message"]["content"] for m in claude.got() if m["type"] == "user"]


def test_worth_it_comes_first_so_the_verdict_stamp_shows_before_the_rest_of_the_summary(opened, claude):
    _, client = opened
    claude.set(answers=[NAMES, WORTH_IT_ONLY, SLOW_REST])
    add(client, ID)

    wait_for(lambda: card(client)["worth_it"] is not None)

    assert (card(client)["worth_it"]["verdict"], card(client)["worth_it"]["tldr"]) == (
        "full", ["Ali says AGI is already here."])
    episode = status(client, ID)
    assert (episode["status"], episode["step"], episode["note"]) == (
        "working", "summary", "Writing the rest of the Summary")
    got = client.get(f"/api/episodes/{ID}/summary").json()
    assert got["summary"] is None and got["worth_it"]["reason"] == "Every minute is good."

    wait_for(lambda: status(client, ID)["status"] == "ready", seconds=10)
    assert summary(client)["worth_it"] == got["worth_it"]  # the early one is saved in the Summary
    assert client.get(f"/api/episodes/{ID}/summary").json()["worth_it"] is None
    [_, first, rest] = asked(claude)
    # The rest gets the factual TL;DR and the chosen times, never the verdict's personal reason or "Worth it if…".
    assert "Ali says AGI is already here." in rest and "Ali says AGI is already here." not in first
    assert "Every minute is good." not in rest and "Worth it if you follow AI." not in rest


def test_both_jobs_start_with_the_same_instructions_and_the_whole_transcript_so_the_prompt_cache_helps(opened, claude):
    _, client = opened
    claude.set(answers=[NAMES, WORTH_IT_ONLY, REST])
    add(client, ID)

    wait_for(lambda: status(client, ID)["status"] == "ready")

    [_, first, rest] = asked(claude)
    transcript = "[00:00:00] S1: Welcome back.\n[00:00:02] S2: Today we talk.\n"
    assert first.startswith("Transcript:\n" + transcript) and rest.startswith("Transcript:\n" + transcript)
    shared = first.index("Write only Worth it?")
    assert rest[:shared] == first[:shared]
    runs = claude.runs()
    assert runs[-1]["prompt"] == runs[-2]["prompt"]


def test_a_rest_reply_that_writes_worth_it_again_keeps_the_early_one(opened, claude):
    _, client = opened
    claude.set(answers=[NAMES, WORTH_IT_ONLY, SUMMARY])  # SUMMARY has its own Worth it?
    add(client, ID)

    wait_for(lambda: status(client, ID)["status"] == "ready")

    assert summary(client)["worth_it"]["reason"] == "Every minute is good."
    assert card(client)["worth_it"]["verdict"] == "full"


def test_a_bad_worth_it_is_retried_once_then_the_summary_didnt_come_out_right(opened, claude):
    _, client = opened
    claude.set(answers=[NAMES, "Sure!", json.dumps({"worth_it": EARLY | {"verdict": "maybe"}})])
    add(client, ID)

    wait_for(lambda: status(client, ID)["status"] == "failed")

    episode = status(client, ID)
    assert (episode["step"], episode["error"]["message"]) == ("summary", "The Summary didn't come out right.")
    assert episode["worth_it"] is None
    assert len(asked(claude)) == 3  # the names, then Worth it? twice; the rest never asked

    claude.set(answers=[WORTH_IT_ONLY, REST])
    claude.forget()
    client.post(f"/api/episodes/{ID}/retry")
    wait_for(lambda: status(client, ID)["status"] == "ready")
    assert summary(client)["worth_it"]["reason"] == "Every minute is good."


def test_after_a_bad_rest_retry_writes_only_the_rest_again(opened, claude):
    _, client = opened
    claude.set(answers=[NAMES, WORTH_IT_ONLY, "Oops", "Oops again"])
    add(client, ID)
    wait_for(lambda: status(client, ID)["status"] == "failed")
    assert card(client)["worth_it"]["verdict"] == "full"  # the early verdict stays on show

    claude.set(answer=REST)
    claude.forget()
    client.post(f"/api/episodes/{ID}/retry")
    wait_for(lambda: status(client, ID)["status"] == "ready")

    [only] = asked(claude)
    assert "Ali says AGI is already here." in only
    assert summary(client)["worth_it"]["reason"] == "Every minute is good."


def test_rewrite_writes_both_again_worth_it_first_and_older_versions_switch_both(opened, claude):
    _, client = opened
    claude.set(answers=[NAMES, WORTH_IT_ONLY, json.dumps(json.loads(REST) | {"theme": "First."})])
    add(client, ID)
    wait_for(lambda: status(client, ID)["status"] == "ready")

    second = EARLY | {"verdict": "tldr", "reason": "The TL;DR says it."}
    claude.set(answers=[json.dumps({"worth_it": second}), json.dumps(json.loads(REST) | {"theme": "Second."})])
    claude.forget()
    client.post(f"/api/episodes/{ID}/summary/rewrite")
    wait_for(lambda: status(client, ID)["status"] == "ready" and summary(client)["theme"] == "Second.")

    assert len(asked(claude)) == 2
    assert summary(client)["worth_it"]["reason"] == "The TL;DR says it."
    assert card(client)["worth_it"]["verdict"] == "tldr"
    [first] = client.get(f"/api/episodes/{ID}/summary").json()["older"]
    client.post(f"/api/episodes/{ID}/summary/switch", json={"version": first["version"]})
    now = summary(client)
    assert (now["theme"], now["worth_it"]["reason"]) == ("First.", "Every minute is good.")
    assert card(client)["worth_it"]["verdict"] == "full"


def test_with_the_ai_signed_out_there_is_no_early_job_and_the_card_just_waits(opened, claude):
    _, client = opened
    claude.set(signed_out=True)
    add(client, ID)

    wait_for(lambda: status(client, ID)["status"] == "waiting_ai")

    episode = status(client, ID)
    assert episode["worth_it"] is None and episode["note"] is None
    assert client.get(f"/api/episodes/{ID}/summary").json() == {"summary": None, "worth_it": None, "older": []}


def test_with_no_ai_set_up_there_is_no_early_job(opened, models, claude, codex):
    _, client = opened
    models.finish()
    claude.path.unlink()  # neither AI is installed
    codex.path.unlink()
    add(client, ID)

    wait_for(lambda: status(client, ID)["status"] == "waiting_ai")

    episode = status(client, ID)
    assert episode["waiting_for_ai"]["reason"] == "no_ai" and episode["worth_it"] is None
    assert client.get(f"/api/episodes/{ID}/summary").json()["worth_it"] is None


def test_youtube_is_never_asked_for_captions(opened, claude, ytdlp):
    _, client = opened
    claude.set(answers=[NAMES, WORTH_IT_ONLY, REST])
    add(client, ID)

    wait_for(lambda: status(client, ID)["status"] == "ready")

    every_arg = [arg for call in ytdlp.calls + ytdlp.download_args for arg in call]
    assert not [arg for arg in every_arg if "sub" in arg or "caption" in arg]


# ── rules that scale with the Episode's length ──

SHORT = {  # a 1-minute video: one person on camera
    "speakers": [{"id": "S1", "name": "Ana", "role": None, "confirmed": False}],
    "lines": [line("S1", 0.0, "Here is the one trick for crisp toast."),
              line("S1", 30.0, "Butter the pan, not the bread.")],
}
SHORT_RAW = {"segments": [{"words": [{"word": w, "start": 0, "end": 0} for w in (
    "Here is the one trick for crisp toast. Butter the pan, not the bread.").split()]}]}


def check_short(reply):
    return checked(json.dumps(reply), SHORT, SHORT_RAW, "")


def short(**changes) -> dict:
    return {"worth_it": {"tldr": [{"text": "Butter the pan, not the bread.", "at": "00:00:30"}],
                         "for": "Anyone who makes toast", "parts": [], "verdict": "tldr",
                         "reason": "The TL;DR is the whole video.", "if": "Worth it if you burn toast.",
                         "fit": "unknown"},
            "theme": "Crisp toast in one trick.", "key_points": [{"text": "Butter the pan.", "at": "00:00:30"}],
            "topics": [], "guests": [], "mentioned": [], "quotes": [],
            "starters": ["Why the pan?", "Which butter?", "How hot?"]} | changes


def test_an_honest_short_summary_with_one_key_point_no_topics_and_no_quotes_is_accepted():
    summary = check_short(short())

    assert [p["text"] for p in summary["key_points"]] == ["Butter the pan."]
    assert summary["topics"] == []
    assert summary["quotes"] == []
    assert summary["worth_it"]["tldr"] == ["Butter the pan, not the bread."]


@pytest.mark.parametrize("reply", [
    short(key_points=[]),  # always at least 1 Key point
    short(theme=""),
    short(starters=["Why the pan?"]),
    short(worth_it=short()["worth_it"] | {"tldr": [{"text": "x" * 141, "at": "00:00:30"}]}),  # over 140 characters
    short(worth_it=short()["worth_it"] | {"tldr": [{"text": "Butter the pan.", "at": "00:05:00"}]}),  # no such moment
    short(worth_it=short()["worth_it"] | {"tldr": ["Butter the pan."]}),  # no ▶ moment at all
])
def test_a_short_summary_still_rejects_bad_output(reply):
    with pytest.raises(BadOutput):
        check_short(reply)


def a_video_of(minutes: int) -> dict:
    return {"speakers": SHORT["speakers"],
            "lines": [line("S1", m * 60.0, f"Minute {m}.") | {"end": m * 60.0 + 60} for m in range(minutes)]}


@pytest.mark.parametrize("minutes, fewest_key_points, topics_needed, quotes_needed", [
    (1, 1, False, False), (4, 1, False, False), (5, 1, True, False), (15, 3, True, False), (20, 4, True, True),
    (180, 4, True, True),
])
def test_how_much_the_summary_needs_grows_with_the_video_s_length(minutes, fewest_key_points, topics_needed,
                                                                   quotes_needed):
    transcript = a_video_of(minutes)
    raw = {"segments": [{"words": [{"word": w, "start": 0, "end": 0} for l in transcript["lines"]
                                   for w in l["text"].split()]}]}
    reply = short(key_points=[{"text": f"Point {n}.", "at": "00:00:00"} for n in range(fewest_key_points)],
                  topics=[{"at": "00:00:00", "title": "All of it", "gist": None}] if topics_needed else [],
                  quotes=[{"text": f"Minute {n}.", "at": links.clock(n * 60)} for n in range(3)] if quotes_needed else [],
                  worth_it=short()["worth_it"] | {"tldr": [{"text": "It counts.", "at": "00:00:00"}]})

    def check(changes):
        return checked(json.dumps(reply | changes), transcript, raw, "")

    assert len(check({})["key_points"]) == fewest_key_points
    with pytest.raises(BadOutput):
        check({"key_points": reply["key_points"][1:]})
    if topics_needed:
        with pytest.raises(BadOutput):
            check({"topics": []})
    if quotes_needed:
        with pytest.raises(BadOutput):
            check({"quotes": reply["quotes"][1:]})


def test_a_tldr_line_over_140_characters_is_retried_once_without_a_word(opened, claude):
    _, client = opened
    too_long = {"worth_it": EARLY | {"tldr": [{"text": "Ali says " + "very " * 30 + "much.", "at": "00:00:02"}]}}
    claude.set(answers=[NAMES, json.dumps(too_long), WORTH_IT_ONLY, REST])
    add(client, ID)

    wait_for(lambda: status(client, ID)["status"] == "ready")

    assert summary(client)["worth_it"]["tldr"] == ["Ali says AGI is already here."]
    assert len(asked(claude)) == 4  # the names, Worth it? twice, then the rest


def test_the_ai_is_told_to_use_only_the_transcript_and_the_youtube_info_and_how_much_this_video_needs(opened, claude):
    _, client = opened
    claude.set(answers=[NAMES, WORTH_IT_ONLY, REST])
    add(client, ID)
    wait_for(lambda: status(client, ID)["status"] == "ready")

    assert "only from the Transcript and the YouTube info" in claude.runs()[-1]["prompt"]
    [*_, rest] = asked(claude)
    assert "This video is under 1 minute long" in rest
    assert "at least 1 Key point" in rest


def test_summary_md_leaves_out_the_parts_a_short_video_has_none_of():
    md = markdown(check_short(short()), SHORT, {"id": "abc", "title": "Toast"})

    assert "## Key points" in md
    for part in ("## Topic timeline", "## Best quotes", "## Mentioned", "## Guest"):
        assert part not in md


def test_an_older_video_s_card_gets_where_its_best_part_starts_from_its_saved_summary_without_asking_an_ai(
        start_server, episode_folder, claude):
    # Two Videos summarised before the card had the Best part's time: one with a Best part, one without.
    for id, best in (("olderBest01", {"start": 6138.0, "end": 6400.0, "why": "The real talk."}), ("olderNone01", None)):
        folder = episode_folder / "Some Channel" / f"2026-01-01 Older [{id}]"
        folder.mkdir(parents=True)
        worth_it = {"verdict": "best_part" if best else "tldr", "tldr": ["Old TL;DR."]}
        (folder / "episode.json").write_text(json.dumps({"id": id, "title": "Older", "show": "Some Channel",
                                                         "duration": 7200, "status": "ready", "worth_it": worth_it}))
        (folder / "summary.json").write_text(json.dumps({"worth_it": worth_it | {
            "for": "Anyone", "best_part": best, "reason": "Because.", "tldr": ["Old TL;DR."]}}))

    app, base = start_server()
    with httpx.Client(base_url=base) as client:
        client.get(f"/open?code={app.state.codes.new()}")
        cards = {e["id"]: e for e in client.get("/api/episodes").json()["episodes"]}

    assert cards["olderBest01"]["worth_it"] == {"verdict": "best_part", "tldr": ["Old TL;DR."], "best_at": 6138.0,
                                                "parts": 1, "total": 262.0, "reason": "Because.", "if": None,
                                                "for_you": False}
    assert cards["olderNone01"]["worth_it"]["best_at"] is None
    saved = json.loads((episode_folder / "Some Channel" / "2026-01-01 Older [olderBest01]" / "episode.json").read_text())
    assert saved["worth_it"]["best_at"] == 6138.0  # filled in once, kept
    assert claude.runs() == []


@pytest.mark.parametrize("saved", [
    [1], "x", {},  # not a Summary
    {"worth_it": "x"},  # a Worth it? that isn't an entry
    {"worth_it": {"verdict": "best_part", "tldr": ["Old TL;DR."], "best_part": "x"}},  # nor is its Best part
    {"worth_it": {"verdict": "best_part", "tldr": ["Old TL;DR."], "best_part": {"why": "No start."}}},
])
def test_an_older_video_with_a_broken_summary_is_left_as_it_is_and_mull_still_starts(start_server, episode_folder, saved):
    worth_it = {"verdict": "best_part", "tldr": ["Old TL;DR."]}
    for id, summary_json in (("brokenOld01", saved),
                             ("goodOld0001", {"worth_it": worth_it | {"best_part": {"start": 754.0, "end": 800.0}}})):
        folder = episode_folder / "Some Channel" / f"2026-01-01 Older [{id}]"
        folder.mkdir(parents=True)
        (folder / "episode.json").write_text(json.dumps({"id": id, "title": "Older", "show": "Some Channel",
                                                         "duration": 7200, "status": "ready", "worth_it": worth_it}))
        (folder / "summary.json").write_text(json.dumps(summary_json))

    app, base = start_server()
    with httpx.Client(base_url=base) as client:
        client.get(f"/open?code={app.state.codes.new()}")
        cards = {e["id"]: e for e in client.get("/api/episodes").json()["episodes"]}

    assert cards["brokenOld01"]["worth_it"] == worth_it  # its stamp, without a time
    assert cards["goodOld0001"]["worth_it"]["best_at"] == 754.0  # one broken folder doesn't stop the others


# ── Worth it?'s parts and Ad breaks: never a link into an ad ──

AD_AT_18_40 = [{"from": "00:18:40", "to": "00:18:40"}]  # "And then what?" is an ad read, say
QUOTES_OUTSIDE = {"quotes": good()["quotes"] + [{"text": "Honestly, I think it looks pretty boring.", "at": "00:06:12"}]}


def test_a_part_that_overlaps_an_ad_break_is_dropped_and_mull_adds_up_the_rest_again():
    made = check(worth_it(parts=[{"from": "00:06:12", "to": "00:06:12", "why": "The boring takeover"},
                                 {"from": "00:18:40", "to": "00:19:02", "why": "Runs into the ad"}])
                 | {"ad_breaks": AD_AT_18_40} | QUOTES_OUTSIDE)

    assert [(p["start"], p["end"]) for p in made["worth_it"]["parts"]] == [(372.0, 402.0)]
    assert (brief(made)["parts"], brief(made)["total"], brief(made)["best_at"]) == (1, 30.0, 372.0)
    assert "Runs into the ad" not in markdown(made, TRANSCRIPT, {"id": "abc", "title": "The handover"})


def test_a_full_verdict_keeps_its_verdict_when_its_optional_part_is_in_an_ad_break():
    made = check(worth_it(verdict="full", parts=[{"from": "00:18:40", "to": "00:18:40", "why": "The ad"}])
                 | {"ad_breaks": AD_AT_18_40} | QUOTES_OUTSIDE)

    assert (made["worth_it"]["verdict"], made["worth_it"]["parts"]) == ("full", [])


def test_watch_the_best_part_with_every_part_in_an_ad_break_is_no_verdict():
    with pytest.raises(NoPartsLeft):
        check(worth_it(parts=[{"from": "00:18:40", "to": "00:19:02", "why": "Mostly the ad"}]) | {"ad_breaks": AD_AT_18_40} | QUOTES_OUTSIDE)


def test_when_ad_breaks_leave_watch_the_best_part_with_no_part_the_stamp_is_withheld_and_retry_writes_it_again(
        opened, claude):
    _, client = opened
    in_the_ad = {"worth_it": EARLY | {"verdict": "best_part", "parts": [
        {"from": "00:00:00", "to": "00:00:00", "why": "The welcome"}]}}
    rest_with_an_ad = json.dumps({k: v for k, v in json.loads(AD_SUMMARY).items() if k != "worth_it"})
    claude.set(answers=[NAMES, json.dumps(in_the_ad), rest_with_an_ad])
    add(client, ID)

    wait_for(lambda: status(client, ID)["status"] == "failed")

    episode = status(client, ID)
    assert (episode["step"], episode["error"]["message"]) == ("summary", "The Summary didn't come out right.")
    assert card(client)["worth_it"] is None  # no stamp that links into an ad

    outside = {"worth_it": EARLY | {"verdict": "best_part", "parts": [
        {"from": "00:00:02", "to": "00:00:02", "why": "The talk"}]}}
    claude.set(answers=[json.dumps(outside), rest_with_an_ad])
    claude.forget()
    client.post(f"/api/episodes/{ID}/retry")
    wait_for(lambda: status(client, ID)["status"] == "ready")
    assert len(asked(claude)) == 2  # Worth it? is written again, not the one in the ad
    assert card(client)["worth_it"]["parts"] == 1 and card(client)["worth_it"]["best_at"] > 0
