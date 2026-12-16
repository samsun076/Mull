# Mull walkthrough sources

The two private review cuts for [#93](https://github.com/samsun076/Mull/issues/93) use NASA’s *3 Weeks in a Capsule*. See the [feature inventory](../docs/videos/features.md), [eight guides](../docs/videos/plan.md), [Worth it? storyboard](../docs/videos/worth-it/storyboard.md), [Talk to it storyboard](../docs/videos/talk-to-it/storyboard.md) and [credits and usage notes](CREDITS.md).

| Files under `~/Mull-walkthroughs/drafts/` | Length | Frames | Interview |
| --- | --- | --- | --- |
| `worth-it.mp4`, `worth-it.vtt`, `worth-it.png` | 1:14 | 2,220 | How long a spacesuit can keep the crew alive |
| `talk-to-it.mp4`, `talk-to-it.vtt`, `talk-to-it.png` | 1:00 | 1,800 | Sleeping without a mattress and the size of the cabin |

The two voice auditions are `voice-samples/George.mp3` and `voice-samples/Eric.mp3` in the same folder. George’s lower register makes it easy to hear when the narration hands over to Jessica Vos. Talk to it opens on the first letters in Chat. Send lands at 2.87 seconds.

Both films are 1920 × 1080 H.264 at 30 fps with 48 kHz stereo AAC. Posters are frame 78. Captions are in the picture. The matching VTT is useful for a transcript or a later clean edit. Enabling both at once will double the captions.

## Check the scripts without using an account

From the repository root on a Mac with Node 22 and Python 3, run `sh walkthroughs/make.sh --check`. It checks syntax and storyboard continuity in a disposable folder. No media, model, account or network is needed.

## Replay the recorded episode

Use your normal HOME, the checkout’s built web app, uv, npm, FFmpeg with ffprobe, and Chrome in Applications. Replaying these excerpts skips both model inference and Claude. Use one shell for this temporary workspace. No media or private AI sessions belong in git.

```sh
umask 077
export T=$(mktemp -d /tmp/mull-flight.XXXXXXXX)
sh walkthroughs/make.sh --prepare
sh walkthroughs/make.sh --replay
sh walkthroughs/make.sh --capture
```

1. **Prepare** installs the locked Mull and promo dependencies in the temporary folder. It fetches the original MP3 and photograph directly from nasa.gov and checks both hashes. The syndicated copy has a different running time.
2. **Replay** restores the text excerpts from the original [Mull run](seed.py). [The fixture](replay.py) checks the two citations against the Transcript. The shorter question omits the formatting request “One line each.” The answer is unchanged.
3. **Capture** can be repeated without an AI call. [The local server](library.py) feeds the recorded results to this checkout. [Chrome](capture.mjs) runs in its own temporary profile, blocks non-local requests and injects the local player before Mull loads. The paste is a synthetic clipboard event. The controls, tooltips, quote checks, player seeks and Kept answer run through Mull. The app and profile close after each capture.

For a new AI take, replace `--replay` with `--process` in a fresh workspace. This requires the preloaded Fast and speaker models in `~/.cache/pod-convo-test-models` and uses a signed-in Claude CLI. Mull runs its speech, speaker, name and Summary steps. [Ask](ask.py) then submits “How big is Orion? Does it have beds?” and saves the response privately.

A fresh response can change the verdict, wording or timing. Inspect `$T/summary.json` and `$T/reply.json` before recording narration. This edit expects **TL;DR is enough**, a Best part at **29:17** and Chat times **3:17** and **32:49**. If those change, re-spot the film in [edit.js](edit.js), [mix.py](mix.py) and the storyboards before updating the guard in [capture.mjs](capture.mjs). Review the 1440 × 1024 CSS-pixel crops and the positions measured during capture.

## Voice and mix

[Captions](captions.mjs) builds the VTT, Remotion timing and one `script.md` per film from the storyboards. The George rows are the complete voice scripts. The NASA rows quote the interview. Check the [non-commercial terms](CREDITS.md) before recording. The following commands need separate approval for a new recording. Run the read-only preflight first and stop if the quota is insufficient.

```sh
node --env-file="$HOME/.config/mull-promo/.env" walkthroughs/quota.mjs
```

[Voices](voices.mjs) sets a premade voice in a temporary copy of the promo script. Only that script draws credits. Each audition uses the same 102 characters. Move earlier samples out of the destination before recording. Listen to the samples, then run each full read once. Keep the MP3 and character alignment together.

```sh
node walkthroughs/voices.mjs George sample
node walkthroughs/voices.mjs Eric sample
node walkthroughs/voices.mjs George worth-it
node walkthroughs/voices.mjs George talk-to-it
```

The following stages are local. **Mix** splits the voice at blank lines, spots the interview, measures the waveforms, synthesizes the score and interface sounds and masters to about −14 LUFS. **Render** uses the promo’s Remotion commands and a private browser profile. Move previous review copies to safety first.

```sh
sh walkthroughs/make.sh --mix
sh walkthroughs/make.sh --render
```

Review stills every few seconds. Listen for the explicit 33-second jump within the Best part, both Chat quotes, the Keep chime and clean handoffs between George and Jessica Vos. Check the credits and both sidecars. Once the renders are verified and the processes have stopped, remove just the temporary folder made above.

```sh
case "$T" in /tmp/mull-flight.????????) rm -r "$T" && unset T ;; esac
```
