# A First look right after paste

**Ticket:** [#71](https://github.com/samsun076/Pod_Convo/issues/71) (ticket 32) · **Date:** 2026-12-12 · **Status:** research only, for Dave to pick (`needs-dave`)
**Words:** as in [`GLOSSARY.md`](../../GLOSSARY.md). Show/Episode here are Channel/Video on screen.

## TL;DR

- **The slow part is not the Mac. It is the Summary.** On this M4 Pro the Mac work for a 3 h 40 min Episode
  (audio, Transcript, Speakers, names) took **3 min 20 s**. The Summary job then took **16 min 25 s**. The 1 h 36 min
  Episode's Summary ran **9 min** and then **failed** ("The Summary didn't come out right."). Spec §6's "Summary ~2 min" only holds
  for short videos.
- **Asking the AI for only Worth it?, from the whole Transcript, took 9–15 s**, even for 3 h 40 min. It agreed with
  the real Summary as often as anything else did. So the real triage answer could be on screen about 3.5 min after
  paste for a 3 h 40 min Episode, instead of about 20 min.
- **The real verdict is itself shaky on close calls.** The Dwarkesh Summary said "Worth the full watch" on its first
  try and "Watch the best part" on Retry. We scored the other four videos, where the Summary didn't change.
- **A First look from metadata only** (title, channel, description, chapters) was ready about 10–17 s after paste. Its
  TL;DR was mostly right, but its **verdict matched only 2 of 4**. YouTube's captions, the first 10 min of our own
  Transcript and the whole Transcript each matched 3 of 4. All of them missed the same video.
- **Captions: no.** They didn't help, they break the spirit of the Transcript rule that Dave set on purpose (#14), they
  add one more YouTube request, and the "en" track got **HTTP 429** on 2 of 5 videos in our test (a known, open yt-dlp
  issue).
- **Partial Transcript: no.** The first 10 min were ready 18–38 s after paste, only 10–30 s after a metadata First
  look. It got one more verdict right than metadata, but for 3 h 40 min the whole Transcript and Speaker names came
  only ~3 min later, and Worth it? first ~15 s after that.
- **Recommendation: a mix, in two parts.** (1) **Worth it? first**: a short AI job right after Speaker names writes the
  real Worth it?, and the Summary job writes the other six parts after it. (2) A **First look** from metadata only, at
  paste: a labelled "likely about" TL;DR and who it's for, **with no verdict chip**. A wrong verdict is the one thing
  that misleads triage, and the real one now comes a few minutes later. Draft build ticket at the end.

---

## 1. What we tested

- **Set-up:** this repo at `build/v1` (56555f1), `uv run mull` with a temp settings dir and Episode folder, models from
  the shared test cache, the Default AI = Dave's signed-in `claude` (its "Recommended" model, which was
  `claude-opus-4-6[1m]` on this login). Apple M4 Pro, 48 GB. yt-dlp 2026.12.06 (the app's own).
- **Videos** (real, public, short and long):

  | # | Video | Channel | Length |
  |---|---|---|---|
  | 1 | Inside the Mind of a Master Procrastinator (`arj7oStGLkU`) | TED | 14:04 |
  | 2 | The Future of Veritasium (`piHGnG4LsmQ`) | Veritasium | 17:35 |
  | 3 | Tools to Improve Your Focus & Concentration (`8e3RC1L5V_Y`) | Andrew Huberman | 37:22 |
  | 4 | An honest conversation about what's happening in AI (`TbKkN1cesTo`) | Dwarkesh Patel | 1:36:02 |
  | 5 | Lex Fridman Podcast #506 (`69lmLakvDdE`) | Lex Fridman | 3:40:02 |

- **Timing:** each video was pasted alone (`POST /api/episodes`), so the line was empty. We polled the card every 1 s
  and read `.transcript-so-far.json` (the Transcript as it is made) to see when the first 1/5/10/30 min were heard.
- **First looks:** one `claude -p` call each, in the same clean room as the app (`--tools ""`,
  `--setting-sources ""`, `--strict-mcp-config`, no API keys, no CLAUDE.md). It used a short prompt modelled on the
  Summary's Worth it? rules: "You have NOT heard the whole video… never invent specifics", and it asked for JSON
  `{tldr, for, verdict, reason, sure}`. Four inputs:
  - **(a)** metadata only: title, channel, date, length, description, chapters (what we already fetch at paste, §6.1);
  - **(b)** (a) + YouTube's original-language auto-captions (`en-orig`, the whole video);
  - **(c)** (a) + the first 10 min of our own Transcript;
  - **(d)** (a) + the whole Transcript. This is not a First look. It tests a "Worth it? first" job.
  We also ran (a) on Haiku to see if a small model is good enough.
- **The answer key:** the verdict in the real Summary that the app wrote (spec §6.6).

## 2. What can show, and when (seconds after paste)

| Video | Card made (metadata) | First look (a) ready¹ | Audio done | First 10 min heard | Transcript done | Chat opens² | Worth it? (real Summary) |
|---|---|---|---|---|---|---|---|
| 1 · 14 min | 2.4 | ~9 | 22.6³ | 29.7 | 32.7 | 35.7 | **89** |
| 2 · 18 min | 2.5 | ~15 | 12.6 | 19.7 | 23.8 | 27.8 | **142** |
| 3 · 37 min | 3.4 | ~11 | 8.4 | 17.5 | 32.7 | 39.7 | **119** |
| 4 · 1 h 36 | 3.2 | ~11 | 13.4 | 27.5 | 76.3 | 95.5 | **failed at 633**; Retry ready 278 s later |
| 5 · 3 h 40 | 2.7 | ~17 | 14.9 | 38.2 | 154.0 | 197.4 | **1187** (~20 min) |

¹ Card time + the measured AI call (6.5–14 s on the Recommended model; 2.3–2.8 s on Haiku).
² When Speaker labels are done. Chat opens when the Transcript is done, and Speaker names follow 3–6 s later.
³ The first paste after the server started was slower (yt-dlp warming up).

What this shows:

- Metadata is on the card **2–3 s** after paste, as spec §6.1 says.
- Speech-to-text is fast. The first window comes back about 3–20 s after the audio is ready (the whole file is decoded
  first, then the model loads), then roughly **1 min of audio per 0.5 s**. Our engine already reports every 35 s window
  as it goes (`speech_worker.py` `cohere()`, `steps.py` `SO_FAR`).
- The Summary job is what users wait for on long videos: 52–110 s for 14–37 min, **~9 min (then failed)** and
  4.6 min on Retry for 1 h 36 min, **16.5 min** for 3 h 40 min (`timings.summary` in `episode.json`: 985 s). It writes seven parts in one
  reply, and one try may take up to 10 min (`SUMMARY_SECONDS`), with one silent retry on bad output.
- **The line makes every wait longer.** With other Episodes ahead in the line, nothing but metadata is ready until
  their Mac work is done. That is where a metadata First look helps most (spec §6, "The line").

## 3. Quality: First look verdict vs the real Worth it?

Verdicts: **TL;DR** = TL;DR is enough · **Best** = Watch the best part · **Full** = Worth the full watch. ✓ = same as the real Summary.

| Video | Real Worth it? | (a) metadata | (a) on Haiku | (b) + captions | (c) + first 10 min | (d) whole Transcript, Worth it? only |
|---|---|---|---|---|---|---|
| 1 · TED | Full | Full ✓ | Best ✗ | Full ✓ | Full ✓ | Full ✓ |
| 2 · Veritasium | TL;DR | Best ✗ | Best ✗ | TL;DR ✓ | TL;DR ✓ | TL;DR ✓ |
| 3 · Huberman | Best | TL;DR ✗ | Best ✓ | TL;DR ✗ | TL;DR ✗ | TL;DR ✗ |
| 4 · Dwarkesh | Full, then Best⁴ | Full | Best | Best | Best | Full |
| 5 · Lex | Best | Best ✓ | Best ✓ | Best ✓ | Best ✓ | Best ✓ |
| **Matches (videos 1, 2, 3, 5)** | | **2/4** | 2/4 (always "Best") | **3/4** | **3/4** | **3/4** |
| Time for the AI call | | 6.5–14 s | 2.3–2.8 s | 8–15 s | 8–15 s | 9–15 s |
| AI input (tokens) | | 1.5–2.4 k | 2–3 k | 4 k (14 min) – 57 k (3 h 40) | 4–5 k | 5 k (14 min) – 62 k (3 h 40) |

⁴ The first Summary failed on a bad time link. The verdict in its reply was "full" (taken from the error details).
Retry wrote a good Summary with "best_part". The real Summary flipped, so this video is a toss-up and is not scored.
Every input landed on one of the two answers the Summary itself gave.

What the answers looked like:

- **(a) metadata.** The TL;DR was good when the description or chapters are rich (Huberman, Lex, Dwarkesh) or the
  video is famous (the TED talk: the AI clearly knew it, and named the "life calendar" ending, which is not in the
  description). It guessed when they are thin: on Veritasium it said Derek was taking "likely a more
  executive/creative director" role, and the real point was that he steps back for his family. The Recommended model marked
  itself "medium" sure on the two hardest cases, which is a useful signal.
- **Haiku** answered "Best, medium" on all five. It is fast but tells you nothing, so it is not good enough for a verdict.
- **(b) captions and (c) first 10 min** gave concrete facts (numbers, names, the actual news), so the TL;DR read
  better. They got Veritasium right where metadata guessed wrong. (c) also over-weighted the opening: on Lex it called
  the first 30 min "the" best part.
- **(d) Worth it? only, whole Transcript** was as fast as a First look, and as accurate as anything we tried. It is
  the only one that reads what the Summary reads, so it is the real answer, not a guess. The one miss (Huberman) was
  missed by every input. TL;DR-is-enough vs Watch-the-best-part is a close call there, and the Summary job itself can
  go either way (as it did on Dwarkesh).
- Five videos is a small sample. It is enough to say that a metadata verdict is a coin flip, that more text helps only
  a little, and that a Worth-it?-only job is quick. It is not enough for exact percentages.

## 4. Captions: may a First look read YouTube's auto-captions?

**Recommendation: no.**

1. **It goes against a rule Dave set on purpose.** The #14 resolution says captions are "not used at all in v1. Not as
   primary, fallback, **quick preview**, or name spell-check." The reason given was "local speech-to-text does
   3h40 in ~2 min, so captions save almost nothing and add a second path to build and test." Spec §6.2 says "YouTube
   captions are never used". §15 lists captions as out of scope. A throwaway First look is exactly the "quick preview"
   that was ruled out. Our timings back the original reason: captions would save ~2 min of Mac work, while the real wait is
   the Summary.
2. **They helped only a little** (3/4 vs 2/4 for metadata, the same as our own first 10 min or a real Worth it?
   a few minutes later; §3).
3. **Terms.** YouTube's Terms (effective 2023-12-15) say you may not "access, reproduce, download, … or otherwise use
   any part of the Service or any Content except … as expressly authorized by the Service", nor "access the Service
   using any automated means". They don't mention captions. Captions are Content, so the same rule covers
   them as audio ([YouTube Terms](https://www.youtube.com/static?template=terms)). The official way to get captions,
   the Data API's `captions.download`, "requires permission to edit the video's captions", so it is not open to
   viewers ([captions.download](https://developers.google.com/youtube/v3/docs/captions/download)). Captions would add a
   second kind of download under the same Terms question as the audio (spec §14.3 already carries the "you are
   responsible" note). This is a factual summary, not legal advice.
4. **More failure and bot-check risk.** Each track is one more request to YouTube. In our test the `en` track failed
   with **HTTP 429 Too Many Requests** on 2 of 5 videos (Huberman, Dwarkesh), again when retried alone; `en-orig`
   worked on all 5. That is yt-dlp's open issue [#13831](https://github.com/yt-dlp/yt-dlp/issues/13831), where a
   maintainer says "Manual subtitles and original language automatic captions are not affected by this HTTP Error 429
   issue. Only subtitles/captions that have been automatically translated into another language are affected", and
   (2026-12-12, in [#18244](https://github.com/yt-dlp/yt-dlp/issues/18244)) that the workarounds "don't work anymore".
   So it could be made to work by asking for `en-orig` only. But it is one more fragile YouTube path to keep alive, on
   top of the audio (yt-dlp research: YouTube changes break things every few weeks). yt-dlp's own options for it are
   `--write-auto-subs`, `--sub-langs`, `--sleep-subtitles` and `youtube:skip=translated_subs` (README).
5. **Size.** Whole-video captions for 3 h 40 min are ~57 k tokens, as big as the Transcript itself. A "quick" First look
   from captions costs as much as a Summary.

## 5. Partial Transcript: a First look from the first N minutes?

**Possible, quick, but not worth it.**

- **How soon:** first 10 min heard at **17–38 s** after paste (30 min: 29–49 s). For a 30 min video the whole
  Transcript is done ~10–15 s later anyway. For a 3 h 40 min video the whole Transcript is done at 2.5 min, and Speaker
  names at 3.3 min.
- **Gain over metadata:** 10–30 s later than a metadata First look, with one more verdict right (3/4 vs 2/4) and a
  more concrete TL;DR. But a real Worth it? from the whole Transcript arrives a few minutes later anyway (about 15 s
  after Speaker names).
- **Cost to build:** a third AI moment per Episode, a job that must wait for "10 min heard" while the line runs, and
  a First look that must then be replaced twice (metadata → partial → real). Not worth it.

## 6. Cost and limits

- Each extra AI call uses the user's own plan. Claude: "Pro and Max plans have a five-hour session limit and a weekly
  limit", "shared across Claude and Claude Code". What uses it up includes "message length", "file attachment size" and
  "model choice" ([Claude Code with Pro/Max](https://support.claude.com/en/articles/11145838-using-claude-code-with-your-pro-or-max-plan),
  [usage best practices](https://support.claude.com/en/articles/9797557-usage-limit-best-practices)). Codex: "Usage
  depends on the model, where the task runs, task complexity, context, reasoning, speed, and tools"
  ([Codex with ChatGPT](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan)).
- **Metadata First look:** ~1.5–2.5 k tokens in, ~200–550 out. For a 3 h Episode, whose Summary reads ~57 k tokens of
  Transcript, that is a few % more. For a 15 min Episode (Summary reads ~4–5 k) it is close to half again, but small
  in absolute terms.
- **Worth it? first** reads the whole Transcript a second time (5 k–62 k tokens). That roughly doubles the *input* of
  each Episode's AI work. The output, which is what makes the Summary slow, barely grows (~300–550 tokens). To keep it
  cheap, put the Transcript first and identical in both calls, so the second call can be served from the prompt cache.
  (Whether cache reads count less against a subscription limit is not published. API pricing does charge less for them.)
- **Opt-in?** No new setting. Both are small next to the Summary already made for every Episode. Skip them when
  there is no AI or the AI is signed out or at its limit. In that case nothing shows, as today, and the card keeps its
  normal "waiting" words. If Dave wants a switch, put it in Settings › Summary: "Show a First look while it's made".

## 7. UX: where it shows and how it's labelled

Keep the metadata First look clearly a guess, and show the real Worth it? early as the real thing.

- **First look (metadata):**
  - **Hub › Summary tab while working** (spec §9): above the 4 steps, a small block headed **First look** with a
    "guess" style (dashed or muted border, no ▶ chips), the line **"From the title and description only. Your Summary
    replaces this."**, then the "likely about" TL;DR (max 3 lines) and *Who it's for*. **No verdict, no Best part.**
  - **Home card / In the works:** no First look text on the card itself (cards stay small). The card keeps showing its
    step and %.
  - **Toast:** unchanged ("Added · Open it"). The First look is one click away.
  - It goes away for good once Worth it? exists. It is never saved as a Summary version, never in Older versions, never
    sent to Chat.
- **Worth it? first (real):** shows at the top of the Summary tab with its normal look, followed by "Writing the rest of the
  Summary…" and the steps. Home's **verdict chip** appears as soon as it exists, which is the triage moment. It is a
  real Worth it?: same rules, time links checked on real Transcript lines.
- **Words:** "First look" is a new glossary term (on screen and in code); _Avoid_: preview, sneak peek, quick summary.

## 8. Recommendation

**Do a mix: "Worth it? first" + (a) a metadata First look without a verdict. Don't do (b) captions or (c) a partial
Transcript.**

| Option | Ready (3 h 40 min) | Verdict matched | Extra AI use | Risk | Pick |
|---|---|---|---|---|---|
| Nothing (today) | Worth it? at ~20 min | n/a | none | slow triage on long videos; a failed Summary leaves nothing | |
| (a) metadata First look | ~17 s | 2/4 | ~2 k tokens | a wrong guess read as fact → so no verdict, clear label | **yes, TL;DR only** |
| (b) + captions | ~20 s | 3/4 | up to Transcript-size | breaks #14 rule, Terms, HTTP 429, second YouTube path | no |
| (c) + first 10 min Transcript | ~50 s | 3/4 | ~5 k tokens | over-weights the opening; third moment to replace | no |
| **Worth it? first** (whole Transcript, own job) | **~3.5 min** | **3/4, and it is the real one** | Transcript read twice (input only) | Summary and Worth it? must agree | **yes** |

Why this mix:

- The real triage answer moves from ~20 min to ~3.5 min on a 3 h 40 min Episode. For a 15–40 min video it moves from
  ~1.5–2.5 min to ~45–55 s. That is the biggest win, and it needs no guessing and no label.
- The metadata First look covers the first minutes, and longer when Episodes wait in the line. It does so at almost no cost.
  Without a verdict it can't send someone the wrong way.
- It keeps the Transcript rule (#14) as Dave set it.

Alternatives for Dave:
- **Worth it? first only** (no First look): simplest; nothing shows for the first ~1–3.5 min, or while in line.
- **First look with a guessed verdict** (as the ticket first asked): one more chip state ("guess") on Home. Our test
  says it is wrong half the time.
- **Nothing:** keep today's flow; the Summary still takes ~16 min for 3 h+ videos.

## 9. Risks

- **The verdict flips.** If the Summary job wrote Worth it? again, it could disagree with the early one. Fix: the
  Summary job is given the early Worth it? and does not write that part. Rewrite still rewrites both, in that order.
- **Usage limits.** It reads the Transcript twice per Episode. Mitigation: same prefix for the prompt cache. If the
  user is at the limit, the early job waits like the Summary (`waiting_ai`).
- **World knowledge in the First look.** For famous videos the AI uses what it knows, which is good, but it is not
  "from the description only". The label must say "guess", and the prompt must say not to invent specifics. It must
  never feed Chat or the Summary.
- **Line order.** Worth it? first is an AI job, so it may overlap the next Episode's Mac work (spec §6, "The line"), like
  the Summary.
- **Found while testing (not this ticket, now gone):** early on 2026-12-12 the speaker-label helper download failed
  with **HTTP 404**. `speakers.py` `pinned()` already pointed at `github.com/samsun076/Mull/releases/…` while the
  repo was still `samsun076/Pod_Convo`, so Setup › models stopped ("Couldn't download the speaker-label helper"). We
  used `MULL_HELPER_URL` to get round it. Later that day the repo was renamed to `samsun076/Mull`, and the URL
  returns 200. Lesson: a code change that points at a renamed repo must land after the rename.
- **Summaries of long Episodes are slow and can fail.** 1 h 36 min failed on a bad time link after ~9 min (after its
  one silent retry). Retry then worked in 4.6 min. This is a
  separate issue. Worth it? first makes it hurt less, because the verdict is already there.

## 10. Draft build ticket (not filed)

> **Title:** 33 · Worth it? first, and a First look while it's made
>
> **Parent:** Pod_Convo v1 build (#31) · **Came from:** `docs/research/first-look.md` (#71)
>
> **Why:** Triage is Mull's core job, but on long videos Worth it? comes last: ~20 min after paste for 3 h 40 min,
> because one AI job writes all seven Summary parts. Asking for Worth it? alone takes ~10–15 s.
>
> **What to build**
> 1. **Worth it? first.** A new one-shot AI job, right after Speaker names (before the rest of the Summary), with the
>    Default AI: the YouTube info + the whole Transcript in → Worth it? out (TL;DR ≤3 lines, Who it's for, Best part or
>    none, verdict + reason). Same rules and checks as §6.6: Best part `from`/`to` on real Transcript lines, one silent
>    retry on bad output. Saved in the Summary, and `worth_it` on the card is set as soon as it is done (Home's verdict
>    chip).
> 2. **The rest of the Summary** is then written as today, but it is given the Worth it? and doesn't write it again. The
>    Transcript goes first and identical in both prompts (prompt cache). **Rewrite** writes both again, Worth it? first.
>    Older versions keep both together.
> 3. **First look.** At paste, once the card exists, one short AI call with only the metadata (title, Channel, date,
>    length, description, chapters) writes `{tldr: 1–3 lines, for}`. No verdict, no Best part. It is shown in the Hub's
>    Summary tab while working, above the steps: heading **First look**, "From the title and description only. Your Summary
>    replaces this.", muted/dashed style from `theme.css`. It is hidden for good once Worth it? exists. It is never a
>    Summary version, never shown on Home cards, never sent to Chat.
> 4. No First look and no early job when there is no AI, it is signed out, or it is at its usage limit (the card keeps its
>    normal waiting state). A failed First look shows nothing (no error).
> 5. Never fetch YouTube captions (spec §6.2 stays as is).
>
> **Acceptance criteria**
> - [ ] For a 3 h+ Episode with an empty line, the verdict chip shows within ~1 min of the Transcript being done, not
>       after the whole Summary (fake AI in tests: Worth it? reply comes before the Summary reply).
> - [ ] The Summary tab shows Worth it? at the top while "Writing the rest of the Summary…" is shown, then all 7 parts.
> - [ ] The Summary job's prompt includes the early Worth it?, and the saved Summary's Worth it? is the early one.
> - [ ] Rewrite makes a new version with a new Worth it? and new other parts. Older versions switch both together.
> - [ ] A bad Worth it? reply gets one silent retry, then the normal "The Summary didn't come out right." with Retry.
> - [ ] The First look appears in the Hub's Summary tab while working, labelled as above, with no verdict. It is gone once
>       Worth it? exists. It is not in `GET /api/episodes/{id}/summary` versions, and not in any Chat's system prompt.
> - [ ] No First look call when the Default AI is missing, signed out or at its limit. A First look failure is silent.
> - [ ] No caption requests to YouTube (test: the fake yt-dlp is never asked for subtitles).
> - [ ] `docs/api.md` documents the new field(s) (e.g. `first_look` on `GET /api/episodes/{id}`, and Summary
>       `status: "worth_it_only"` or similar). The spec §6.6/§9 and `GLOSSARY.md` gain **First look**.
> - [ ] Tests: pytest for the job order, checks and the no-AI case; vitest for the First look block and its hand-over.
>
> **Out of scope:** captions; a First look from a partial Transcript; a guessed verdict chip; making the rest of the
> Summary itself faster.
>
> Label: `needs-dave` (pick: this mix, Worth it? first only, or with a guessed verdict).

## Sources

Primary sources and our own measurements:

- Our code: `src/mull/summary.py`, `src/mull/summary-prompt.md` (Worth it? rules), `src/mull/speech_worker.py`
  (35 s windows, segments as it goes), `src/mull/steps.py` (`SO_FAR`, `SUMMARY_SECONDS`), `src/mull/speakers.py`
  (`pinned()`), spec §6, §6.6, §9, §15; ticket #14 resolution.
- Measurements: this Mac, 2026-12-12, the five videos above. Raw logs were not kept (temp folders deleted).
- YouTube Terms of Service, effective 2023-12-15: https://www.youtube.com/static?template=terms
- YouTube Data API `captions.download`: https://developers.google.com/youtube/v3/docs/captions/download
- yt-dlp README (subtitle options, `--sleep-subtitles`, `youtube:skip=translated_subs`, `-t sleep`):
  https://github.com/yt-dlp/yt-dlp/blob/master/README.md
- yt-dlp issue #13831 (HTTP 429 on auto-translated captions, open): https://github.com/yt-dlp/yt-dlp/issues/13831 ·
  #18244 (closed as duplicate 2026-12-12): https://github.com/yt-dlp/yt-dlp/issues/18244
- Earlier research: `docs/research/yt-dlp.md` on branch `research/yt-dlp` (captions are fetchable in seconds, Terms).
- Claude plan limits: https://support.claude.com/en/articles/11145838-using-claude-code-with-your-pro-or-max-plan ·
  https://support.claude.com/en/articles/9797557-usage-limit-best-practices
- Codex with a ChatGPT plan: https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan
