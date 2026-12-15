# Build notes for the chosen direction

These are proposed changes to [§6.6 and Home](../../spec/v1.md), for a later build ticket. The [trial](calibration.md) exercised only the first job.

## Keep the first verdict fast

- Keep `steps.WriteSummary` at two jobs. Snapshot the approved revision when the first request starts, including its normal single retry. Keep `summary.instructions` and the Transcript-first `summary.question` prefix common to both requests. Append JSON-quoted notes as preference data only to the first suffix before `WORTH_IT_ASK`. Don’t let notes or Transcript text change the task, grant tools or supply Video facts.
- Replace the default Worth it? paragraph. Leave custom Summary prompts intact. Surface a link to review an older prompt if it still contains the “most videos” instruction. The fixed format must protect grounding, allowed fields and privacy even with a custom prompt.
- Preserve `tldr | best_part | full`. Replace the singular range in new replies with `parts[]` and add a nullable `if`. For a build, add `fit: matched | mixed | unknown` so the app can distinguish mixed taste from a gap. Require a conditional for mixed and unknown. No notes forces unknown. Only matched and mixed get **For you**. That extra flag wasn’t in the trial.
- Keep one to three TL;DR entries, each at most 140 characters, with checked line links. For each range validate the first and last included Transcript lines as `checked_worth_it` does, extending through the last line’s end or the next start, whichever comes first. Require a short reason, positive length, strict chronological order and no overlap. Require 1–3 ranges for parts, allow 0–3 for full and none for TL;DR. Avoid filler on short Videos. Calculate total seconds locally and round only the displayed sum. Under a minute show seconds.
- Keep `worth-it.json` and the early Home update. Give job two the factual TL;DR, audience and chosen time bounds. Omit notes, feedback and personal rationale from `rest_ask`. If confirmed Ad breaks invalidate a pick, remove it and recalculate. If that empties a parts verdict, withhold the broken stamp and offer Retry. Never link to an ad. Keep taste data out of `summary.for_ai` for Video Chats.

## Preserve the library

- Extend `brief` with checked total, count, reason, condition and whether the verdict used notes. Keep `best_at` for the first time button. Read an old singular Best part as one range. Never label an older general verdict personal. Older versions and Markdown use the matching saved verdict and time links. No migration calls.
- Saving notes affects future Summaries and explicit Rewrites. No background rejudging. On Rewrite the old stamp stays until the replacement saves. A failed second job reuses the saved early verdict on Retry. Switching older versions restores that version’s stamp.
- Store a local revision ID with the verdict, never a copy of the notes. If preferences changed, offer **Rewrite with current notes** in the Hub. Dismissing a review or changing a listening window leaves existing verdicts alone. A late review suggestion against a replaced revision must be reviewed again.
- B adds one optional named duration, confirmed alongside the notes. Derive it from explicit words only. Editing or removing that sentence invalidates the duration until reconfirmed. Switching between **Walk** and **Any time** requires no model request.

[Back to Taste](README.md)
