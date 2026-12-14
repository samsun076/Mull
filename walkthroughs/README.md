# Mull walkthrough sources

The two private review cuts for [#93](https://github.com/samsun076/Mull/issues/93) use NASA’s *3 Weeks in a Capsule*. See the [feature inventory](../docs/videos/features.md), [eight guides](../docs/videos/plan.md), [Decide storyboard](../docs/videos/decide/storyboard.md), [Talk to it storyboard](../docs/videos/talk-to-it/storyboard.md) and [credits and usage notes](CREDITS.md).

| Files under `~/Mull-walkthroughs/drafts/` | Length | Frames | Interview |
| --- | --- | --- | --- |
| `decide.mp4`, `decide.vtt`, `decide.png` | 1:14 | 2,220 | Time a spacesuit buys the crew |
| `talk-to-it.mp4`, `talk-to-it.vtt`, `talk-to-it.png` | 1:16 | 2,280 | Sleeping without a mattress and the size of the cabin |

Both are 1920 × 1080 H.264 at 30 fps with 48 kHz stereo AAC. Posters are frame 78. Captions are in the picture. The matching VTT is useful for a transcript or a later clean edit. Enabling both at once will double the captions.

## Check the scripts without using an account

From the repository root on a Mac with Node 22 and Python 3, run `sh walkthroughs/make.sh --check`. It checks syntax and storyboard continuity in a disposable folder. No media, model, account or network is needed.

## Record a new take

Use your normal HOME, the checkout’s built web app, uv, npm, FFmpeg with ffprobe, Chrome in Applications and a signed-in Claude CLI. The existing Fast speech and speaker models must be available in `~/.cache/pod-convo-test-models`. Use one shell for this temporary workspace. No media or private AI sessions belong in git.

```sh
umask 077
export T=$(mktemp -d /tmp/mull-flight.XXXXXXXX)
sh walkthroughs/make.sh --prepare
sh walkthroughs/make.sh --process
sh walkthroughs/make.sh --capture
```

1. **Prepare** installs the locked Mull and promo dependencies in the temporary folder. It fetches the original MP3 and photograph directly from nasa.gov and checks both hashes. The syndicated copy has a different running time.
2. **Process** uses real Claude capacity. [Seed](seed.py) creates an isolated library, links the shared models and runs Mull’s Transcript, Speaker, name and Summary steps. The speaker helper comes from Mull’s pinned release. [Ask](ask.py) uses the same prompt and helper as a new Chat, saves the raw reply privately and checks the time chips. The question is “How big is Orion? Does it have beds? One line each.”
3. **Capture** can be repeated without an AI call. [The local server](library.py) feeds the recorded results to this checkout. [Chrome](capture.mjs) runs in its own temporary profile, blocks non-local requests and injects the local player before Mull loads. The paste is a synthetic clipboard event. The controls, tooltips, quote checks, player seeks and Kept answer run through Mull. The app and profile close after each capture.

A fresh response can change the verdict, wording or timing. Inspect `$T/summary.json` and `$T/reply.json` before recording narration. This edit expects **TL;DR is enough**, a Best part at **29:17** and Chat times **3:17** and **32:49**. If those change, re-spot the film in [edit.js](edit.js), [mix.py](mix.py) and the storyboards before updating the guard in [capture.mjs](capture.mjs). Review the 1440 × 1024 CSS-pixel crops and the positions measured during capture.

## Voice and mix

[Captions](captions.mjs) builds the VTT, Remotion timing and one `script.md` per film from the storyboards. The River rows are the complete voice scripts. The NASA rows quote the interview. Check the [non-commercial terms](CREDITS.md) before recording. The following commands need separate approval for a new recording. Run the read-only preflight first and stop if the quota is insufficient.

```sh
node --env-file="$HOME/.config/mull-promo/.env" walkthroughs/quota.mjs
```

Only the promo voice command uses credits. Set its working directory to the chosen script folder. The promo’s test phrase is fixed. Audition it once, then record each full script once. Keep the MP3 and character alignment together.

```sh
repo=$PWD
(cd "$T/decide" && node --env-file="$HOME/.config/mull-promo/.env" "$repo/promo/voice.mjs" test)
for film in decide talk-to-it; do
    (cd "$T/$film" && T="$T/$film" node --env-file="$HOME/.config/mull-promo/.env" "$repo/promo/voice.mjs" full) || break
done
```

The following stages are local. **Mix** splits the voice at blank lines, spots the interview, measures the waveforms, synthesizes the score and interface sounds and masters to about −14 LUFS. **Render** uses the promo’s Remotion commands and a private browser profile. Move previous review copies to safety first.

```sh
sh walkthroughs/make.sh --mix
sh walkthroughs/make.sh --render
```

Review stills every few seconds. Listen for the explicit 33-second jump within the Best part, both Chat quotes, the Keep chime and clean handoffs between River and Jessica Vos. Check the credits and both sidecars. Once the renders are verified and the processes have stopped, remove just the temporary folder made above.

```sh
case "$T" in /tmp/mull-flight.????????) rm -r "$T" && unset T ;; esac
```
