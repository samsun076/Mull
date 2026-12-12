# Mull promo

A 69⅓-second launch film and a 40-second instrumental Short for [#60](https://github.com/samsun076/Mull/issues/60). Both are 30 fps H.264 with stereo AAC. See [credits](CREDITS.md) before publication. Keep **elevenlabs.io** in the narrated title and use that version only for non-commercial purposes.

## Re-render using the finished films

The three local MP4s in `~/Mull-promo` are the only footage needed for this route. It keeps the demo section as edited, reuses the finished voice mix, and rebuilds the animated opening, closing, thumbnail and instrumental scores. It calls no AI services. Render into a **different folder** from the originals. Use Node 22, npm, uv and FFmpeg with ffprobe on PATH. Start at the repository root.

```sh
uv sync --frozen
cd promo
npm ci
umask 077
export T="$(mktemp -d)"
export OUT="$T/review"
MASTERS="$HOME/Mull-promo" sh render.sh
```

Review the files in `$OUT` before removing scratch. Keep the release description with the original masters. To preview a single frame after setup, run `npm run still -- Mull "$T/frame.png" --frame=825`. Change `Mull` to `Short` for vertical or `Cover` for the still at frame zero. Remotion fetches a headless shell into node_modules on first use.

## How the edit works

At 90 BPM a beat is 20 frames and a bar is 80. The 26-bar main edit in [index.jsx](index.jsx) has the mug at 0s, the time dilemma at 4s, hook at 13⅓s, demo at 16–56s, Mac and AI beats at 56s, and install card at 64s. The Short uses a separate 15-bar time map. The score in [score.py](score.py) renders offline with NumPy and SciPy. [mix.py](mix.py) places each voice phrase, ducks the score, and masters to about −14 LUFS. [render.sh](render.sh) renders and muxes locally. It overwrites its output filenames.

## Replace the demo with fresh footage

Raw recordings, speech, generated takes.json and public/ media are intentionally absent from git. This route requires a working local Claude login, a model cache already populated with Mull's Fast speech and speaker models, and permission to use the source. A new run can change the verdict, timestamps, Chat and latency. Inspect each stage in `$T/check.png` and adjust cuts accordingly. Do not use your normal browser profile or real Mull folders.

Start with the installation steps above and a new T. From promo/, start a local branch server and a dedicated browser. Keep this shell open. The temporary open file contains a one-time code, so keep it private.

```sh
umask 077
export T="$(mktemp -d)"
export OUT="$T/review"
export MULL_SETTINGS_DIR="$T/settings"
mkdir "$T/settings" "$T/videos"
ln -s "$HOME/.cache/pod-convo-test-models" "$T/settings/models"
printf '{"episode_folder":"%s/videos","look":"dark","default_ai":"claude","models_ready":true,"setup_seen":true}' "$T" > "$T/settings/settings.json"
export MULL_PORT="$(../.venv/bin/python -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')"
(cd .. && exec env HF_HUB_OFFLINE=1 uv run --frozen mull) > "$T/open" 2>"$T/server.log" &
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --no-first-run --disable-sync --no-default-browser-check --mute-audio --user-data-dir="$T/chrome" --remote-debugging-port=0 --window-size=2560,1440 about:blank > "$T/browser.log" 2>&1 &
chrome_pid=$!
```

Once both processes are ready, run `node capture.mjs STAGE` once per stage, in this order.

1. `open`, `add`, `hub`, `steps`. These capture one private Chrome page over CDP. The first action after opening adds the real YouTube link. The steps stage samples once a second.
2. Once the Transcript is ready, run `read`. Check the actual Summary before `play`. If needed, update the Best part locator, excerpt in-point and script.
3. `ask` sends one real question. Check the answer's time chip before `hover` and `keep`. Update selectors when it differs from 19:46.
4. Check `events.json` per take and the printed click positions. [conform.mjs](conform.mjs) maps the original take times to edit frames. Update that mapping, especially play/1.jpg and keep/4.jpg, and the crops and cursor positions in index.jsx if the capture changed.
5. For the direct cut to the CC excerpt, put a licensed 1080p source in `$T/talk.mp4`. The original was the video-only stream from `../.venv/bin/yt-dlp --ignore-config -f 'bv[height<=1080]' -o "$T/talk.mp4" 'https://www.youtube.com/watch?v=LR5QNrIfub8'`. Verify the license again before reuse.
6. Stop only this run's server and browser after confirming their PIDs. The server PID is in `$T/settings/running.json` and the browser PID is `$chrome_pid`. Remove the symlink itself with `unlink "$T/settings/models"` after shutdown. Keep the shared models.
7. Run `sh render.sh` with MASTERS unset. Without `$T/speech.mp3` this creates the two instrumental videos and thumbnail.

### Optional new narration

[script.md](script.md) holds the voice copy. Only quoted paragraphs are sent. A new ElevenLabs generation consumes credits. Check rights and available free quota first. The optional command is `node --env-file=/path/to/private.env voice.mjs full` with ELEVENLABS_API_KEY supplied only in that private environment file. The separate `test` mode generates one short River sample. Never store credentials in the checkout. For a new take, update the expected duration and re-time the phrase boundaries in [mix.py](mix.py) against `$T/speech.json` and the pauses in the MP3 before rendering.

To replace only the narration, use a fresh scratch directory with the new take, then run from promo/. This retains the existing video stream. The 720p copy uses the same mix.

```sh
../.venv/bin/python score.py "$T/music.wav"
../.venv/bin/python mix.py "$T" --voice-only
ffmpeg -i "$HOME/Mull-promo/mull-promo-16x9.mp4" -i "$T/narrated.m4a" \
  -map 0:v:0 -map 1:a:0 -t 69.333333 -c copy -movflags +faststart "$T/main.mp4"
ffmpeg -i "$T/main.mp4" -vf scale=1280:720:flags=lanczos -c:v libx264 \
  -preset slow -pix_fmt yuv420p -crf 28 -maxrate 900k -bufsize 1800k \
  -c:a aac -ar 48000 -b:a 96k -movflags +faststart "$T/small.mp4"
```

## Review and cleanup

Check the whole timeline, especially the Best part jump, moment tooltip, kept answer, and install command. Check streams with `ffprobe -hide_banner FILE` and levels with `ffmpeg -i FILE -af loudnorm=print_format=json -f null -`. Save reviewed finals outside T. Remove only this run's temporary T directory, promo/public, promo/takes.json and promo/node_modules. No publishing step is included.
