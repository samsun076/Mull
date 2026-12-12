#!/bin/sh
# Render privately. T holds the isolated takes. OUT is reserved for publishable files.
set -eu
: "${T:?Set T to an absolute working directory}"
OUT=${OUT:-"$HOME/Mull-promo"}
mkdir -p "$OUT"
if [ -n "${MASTERS:-}" ]; then
    mkdir -p public
    cp "$MASTERS/mull-promo-16x9-no-voice.mp4" public/main.mp4
    cp "$MASTERS/mull-short-9x16.mp4" public/short.mp4
    printf '%s\n' '{"locked":true}' > takes.json
    ffmpeg -loglevel error -y -i "$MASTERS/mull-promo-16x9.mp4" -vn -c:a copy "$T/narrated.m4a"
else
    node conform.mjs
fi
python=${PYTHON:-../.venv/bin/python}
"$python" score.py "$T/music.wav"
"$python" score.py "$T/short.wav" --short
"$python" mix.py "$T"
npm run still -- Cover "$OUT/thumbnail.png" --overwrite
render() {
    npm run render -- "$1" "$T/$2.mp4" --codec=h264 --crf=15 --concurrency=5 --image-format=png --overwrite
}
mux() {
    duration=$(ffprobe -v error -show_entries stream=duration -select_streams v:0 -of csv=p=0 "$T/$1.mp4")
    ffmpeg -loglevel error -y -i "$T/$1.mp4" -i "$T/$2.m4a" -map 0:v:0 -map 1:a:0 \
        -t "$duration" -c copy -movflags +faststart "$OUT/$3.mp4"
}
render Mull main
mux main instrumental mull-promo-16x9-no-voice
if [ -n "${MASTERS:-}" ] || [ -f "$T/speech.mp3" ]; then
    mux main narrated mull-promo-16x9
fi
render Short short
mux short short mull-short-9x16
