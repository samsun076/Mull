#!/bin/sh
# Keep all dependencies, Chrome profiles and captures in one disposable directory.
set -eu
umask 077
cd "$(dirname "$0")/.."
root=$PWD
case "${1:-}" in
    --check) check=1 ;;
    '') check=0 ;;
    *) echo 'Usage: sh walkthroughs/make.sh [--check]' >&2; exit 1 ;;
esac
T=$(mktemp -d /tmp/mull-guides.XXXXXXXX)
export T
trap 'rm -rf "$T"' EXIT
export TMPDIR="$T/tmp"
export OUT="$HOME/Mull-walkthroughs/drafts"
if [ "$check" = 1 ]; then
    OUT=$T/check
else
    for film in decide talk-to-it; do
        for ext in mp4 png vtt; do
            if [ -e "$OUT/$film.$ext" ]; then
                echo "Move the previous $film.$ext to safety before rendering again." >&2
                exit 1
            fi
        done
    done
fi
mkdir -p "$TMPDIR" "$T/edit/public" "$OUT"

# Only the web server is needed. Omit the speech and media toolchains.
uv venv --python 3.12 "$T/venv"
uv export --frozen --no-dev --no-emit-project --no-hashes | grep -E '^(fastapi|pydantic|uvicorn|starlette)==' > "$T/web.txt"
uv pip install --python "$T/venv" -r "$T/web.txt"
uv pip install --python "$T/venv" --no-deps -e .
cp promo/package.json promo/package-lock.json "$T/edit/"
cp walkthroughs/*.py walkthroughs/*.mjs walkthroughs/edit.js walkthroughs/index.jsx walkthroughs/render.sh "$T/edit/"
cp site/mockups/signal/cover-0.webp site/mockups/signal/mull.svg "$T/edit/public/"
for i in 0 1 2; do
    ffmpeg -loglevel error -i "site/mockups/signal/cover-$i.webp" -q:v 1 "$T/edit/cover-$i.jpg"
done
cd "$T/edit"
npm ci --prefer-offline --no-fund --no-audit
node capture.mjs
node captions.mjs "$root/docs/videos"
if [ "$check" = 0 ]; then
    sh render.sh decide talk-to-it
fi
