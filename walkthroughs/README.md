# Mull walkthrough sources

For [#93](https://github.com/samsun076/Mull/issues/93). See the [feature list](../docs/videos/features.md), [series plan](../docs/videos/plan.md), [Decide](../docs/videos/decide/storyboard.md) and [Talk to it](../docs/videos/talk-to-it/storyboard.md). Read [credits](CREDITS.md) for the boundaries of the fictional demo.

## Rebuild locally

Run from the repository root on a Mac with uv, Node 22, npm, Google Chrome in Applications, ffmpeg and ffprobe. Keep your usual HOME. Use the checked-in web build. There’s no need to run Mull separately, sign in or fetch any models.

```sh
sh walkthroughs/make.sh --check
sh walkthroughs/make.sh
```

The optional first command tests capture and caption timing, then removes the takes. The second also renders the private drafts below, refusing to overwrite an earlier cut. Each run uses a fresh temporary workspace and the [promo’s lockfile](../promo/package-lock.json). Installing tool dependencies may need network access. All demo material is local.

| Files under `~/Mull-walkthroughs/drafts/` | Length | Frames |
| --- | --- | --- |
| `decide.mp4`, `decide.vtt`, `decide.png` | 1:14 | 2,220 |
| `talk-to-it.mp4`, `talk-to-it.vtt`, `talk-to-it.png` | 1:16 | 2,280 |

Both MP4s are silent H.264 at 1920 × 1080 and 30 fps. Captions appear in the picture. Use the VTT for a transcript or a later clean edit to avoid displaying them twice. Each poster is a full-resolution still from frame 78.

## How the edit fits together

1. [library.py](library.py) starts this checkout’s FastAPI app on a free loopback port with separate settings and Video folders. Its test hooks substitute local metadata, processing steps and a scripted CLI stream. The Add endpoint, queue, events, citation checks and Kept files run through Mull. The settings folder’s models link is unused.
2. [capture.mjs](capture.mjs) adapts the [promo capture](../promo/capture.mjs) to a private headless Chrome profile. It provides a local player before the app loads, blocks non-local requests, sends a paste event without touching the clipboard and takes high-resolution screen captures. It records control positions and checks the target times on each seek. It closes that profile and stops only its own child server.
3. [captions.mjs](captions.mjs) reads the time ranges and caption column in each storyboard. It checks continuity and writes the VTT and the timing data used by Remotion. Keep the opening title and its question separated by a full stop and a space. Bold in the table becomes the orange accent.
4. [edit.js](edit.js) places the captures, camera, pointer, emphasis and playback cues in seconds. Crops use the original 1440 × 1024 CSS pixel coordinates. [index.jsx](index.jsx) renders them at 30 fps, including the waveform inside the player. After a layout change, check the crops as well as the measured control positions.
5. [render.sh](render.sh) uses the promo’s Remotion commands, the installed Chrome with a temporary profile and ffprobe. Review frames every few seconds, especially the two time chip jumps, tooltip placement and the Kept tab. [make.sh](make.sh) removes the scratch directory, including footage, Python environment, node_modules and render caches, on exit.
