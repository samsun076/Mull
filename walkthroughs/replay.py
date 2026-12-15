"""Restore only the on-screen excerpts from the episode 28 Mull take. No model or account needed."""
import json
import os
from pathlib import Path

from mull import links

# The original prompt also requested one line each. The cold open shows just the two questions.
question = "How big is Orion? Does it have beds?"
answer = '''Orion has about 300 cubic feet of space, roughly a double minivan, for four crew [00:03:17].

No beds or mattress, just a thin blanket-style sleeping bag with straps and D-rings to attach it to the structure [00:32:49].

Moments:
[00:03:17] "you're talking about a maybe like a double minivan"
[00:32:49] "not so much with the beds. There's no mattress"'''

# Extracts from the speech step around the two time chips. Only the starts are used for playback.
lines = [
    (197.13, 2, "Okay, so. Basically, volume wise, you're talking about a maybe like a double minivan, you know? "
                "So like, if you take the size of a minivan, if you've ever been on a road trip, you try to squeeze "
                "four or six people in a minivan, it can be kind of tight. But if you double that volume, that's "
                "kind of what we're talking about."),
    (249.14, 1, "Okay, cool. But it's sounds like you said double minivan for four people. That's more space than I would think."),
    (1757.20, 2, "So it has a it has another locker. A—"),
    (1759.56, 1, "Locker. Okay, cool."),
    (1760.69, 2, "Just another locker."),
    (1790.39, 2, "So 144 hours, basically six days."),
    (1943.78, 1, "Seats go in lockers."),
    (1955.62, 1, "The screens stay, chairs go, suits go, and it opens up this whole thing."),
    (1959.85, 2, "Yep."),
    (1960.16, 1, "Oh, that's so cool. You know what I did skip over because you did briefly mention it and then "
                 "I just sort of skipped over it, but beds, you know, like sleeping. It sounds like it's just going "
                 "to be a sleeping bag strapped to a wall."),
    (1969.49, 2, "Right, yeah, I was going to say not so much with the beds. There's no mattress, no, but there's "
                 "also no gravity. So it's kind of cool. And this is this, it's very similar to On Space Station. "
                 "They find themselves rather comfortable once, you know, they adjust that whole, you know."),
    (2016.10, 2, "Got various straps in places so that where you want to feel that snuggy feeling, right, you can "
                 "do it tight. But for the most part, they actually like to just kind of leave it a little bit loose "
                 "and they're, you'll see them, they kind of sleep like zombies."),
    (2047.50, 2, "None of that gets used. They just the just floating there feels nice, you know. If you can imagine "
                 "if you just kind of let your body just float in a pool."),
    (2056.17, 1, "Oh yeah, that's a good feeling. That's a good feeling."),
]
transcript = {
    "speakers": [
        dict(id="S1", name="Gary Jordan", role="host", confirmed=False),
        dict(id="S2", name="Jessica Vos", role="guest", confirmed=False),
    ],
    # The local player seeks to the original timestamps. End the excerpts at the next entry or 30 seconds.
    "lines": [dict(start=at, end=min(at + 30, lines[i+1][0] if i+1 < len(lines) else at+2),
                   speaker=f"S{speaker}", text=text) for i, (at, speaker, text) in enumerate(lines)],
}
summary = {
    "written": "2026-12-14T23:37:41.049445+00:00",
    "ai": "claude",
    "worth_it": {
        "tldr": [
            "Orion holds four crew for up to 21 days in about double a minivan's space, with real missions likely 15–16 days.",
            "A flywheel exercise box doubles as the hatch step; sleep is a thin bag strapped to a wall; the toilet is smaller than a phone booth.",
            "Built for the worst: suits keep crew alive 144 hours in a depressurized cabin, and the capsule can right itself after splashdown.",
        ],
        "for": "Space fans curious about the day-to-day realities of living in NASA's Orion capsule.",
        "best_part": dict(start=1757.2, end=1943.78, why="How crews would live in their suits for six days if the cabin lost pressure."),
        "verdict": "tldr",
        "reason": "A friendly, casual tour; the TL;DR covers the main facts unless you want all the small details.",
    },
    "theme": "Living and surviving for weeks inside Orion means fitting every need — air, food, exercise, sleep, a toilet and emergency backups — into a space about the size of two minivans.",
    "key_points": [], "quotes": [], "ad_breaks": [], "topics": [], "mentioned": [], "guests": [],
    "starters": [
        "Why will Orion missions likely last only 15–16 days if it's built for 21?",
        "How does the crew eat and drink while living in their suits for six days?",
        "What does the exercise device do besides helping astronauts work out?",
    ],
}


if __name__ == "__main__":
    dest = Path(os.environ["T"])
    _, chips, moments = links.check(answer, transcript)
    assert [c["time"] for c in chips] == [197.13, 1969.49]
    reply = dict(question=question, text=answer, chips=chips, moments=moments)
    for name, payload in [("summary", summary), ("transcript", transcript), ("reply", reply)]:
        with (dest / f"{name}.json").open("x") as file:
            json.dump(payload, file, ensure_ascii=False)
