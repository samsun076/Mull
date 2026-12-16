#!/bin/sh
# Run one stage at a time. Real AI and rendering are explicit. No stage calls ElevenLabs.
set -eu
umask 077
cd "$(dirname "$0")/.."
root=$PWD
case "${1:-}" in
    --check)
        T=$(mktemp -d /tmp/mull-flight.XXXXXXXX)
        trap 'rm -r "$T"' EXIT
        export T
        cd "$T"
        node "$root/walkthroughs/captions.mjs" "$root/docs/videos"
        for source in "$root"/walkthroughs/*.mjs; do node --check "$source"; done
        /usr/bin/python3 -c 'import ast, sys; [ast.parse(open(p).read(), p) for p in sys.argv[1:]]' "$root"/walkthroughs/*.py
        echo "Storyboards, captions and scripts checked."
        exit ;;
    --prepare|--process|--replay|--capture|--mix|--render) ;;
    *) echo 'Choose --check, --prepare, --process, --replay, --capture, --mix or --render' >&2; exit 1 ;;
esac

: "${T:?First export T using mktemp as in the README}"
case "$T" in
    /tmp/mull-flight.????????) test -d "$T" && test ! -L "$T" || exit 1 ;;
    *) echo 'Use a new temporary walkthrough directory' >&2; exit 1 ;;
esac
export TMPDIR="$T/tmp"
export MULL_SETTINGS_DIR="$T/settings"
export HF_HUB_OFFLINE=1
export OUT="$HOME/Mull-walkthroughs/drafts"
py="$T/venv/bin/python"

if [ "$1" = --prepare ]; then
    mkdir "$TMPDIR" "$T/settings" "$T/library" "$T/edit" "$T/edit/public"
    shared="$HOME/.cache/pod-convo-test-models"
    mkdir -p "$shared"
    ln -s "$shared" "$T/settings/models"
    UV_PROJECT_ENVIRONMENT="$T/venv" uv sync --frozen --no-dev
    cp promo/package.json promo/package-lock.json "$T/edit/"
    cp site/mockups/signal/mull.svg "$T/edit/public/"
    cd "$T"
    curl -qfsS --proto '=https' -o nasa.mp3 https://www.nasa.gov/wp-content/uploads/2023/07/ep28_3_weeks_in_a_capsule.mp3
    curl -qfsS --proto '=https' -o episode.jpg https://www.nasa.gov/wp-content/uploads/2018/01/28127531854_20bffd31b0_k.jpg
    printf '%s\n' '6707943243abf7bd13b36a719ceb43a94c718bc19f26a3463828e1105a4fc7ac  nasa.mp3' \
        '74375163d4c60c63206ebd4d33b3b86bcaa579fb957eb1c890a090c25d682d8b  episode.jpg' | shasum -a 256 -c -
    cp episode.jpg edit/public/
    cd edit
    npm ci --prefer-offline --no-fund --no-audit
fi
cd "$T/edit"
cp "$root"/walkthroughs/*.py "$root"/walkthroughs/*.mjs "$root"/walkthroughs/edit.js \
    "$root"/walkthroughs/index.jsx "$root"/walkthroughs/render.sh .
node captions.mjs "$root/docs/videos"
case "$1" in
    --process)
        test -d "$T/settings/models/hub" && test -d "$T/settings/models/fluidaudio" || {
            echo 'Preloaded speech and speaker models needed' >&2; exit 1
        }
        "$py" -B seed.py
        "$py" -B ask.py ;;
    --replay) "$py" -B replay.py ;;
    --capture) node capture.mjs ;;
    --mix)
        "$py" "$root/promo/score.py" "$T/music.wav"
        "$py" -B mix.py ;;
    --render)
        mkdir -p "$OUT"
        for film in worth-it talk-to-it; do
            for ext in mp4 png vtt; do
                if [ -e "$OUT/$film.$ext" ]; then
                    echo "Move the previous $film.$ext to safety first." >&2
                    exit 1
                fi
            done
        done
        sh render.sh worth-it talk-to-it ;;
esac
