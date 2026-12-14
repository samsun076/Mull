#!/bin/sh
# Run inside the scratch edit directory after capture.mjs. Never write media in the checkout.
set -eu
: "${OUT:?Set OUT to your private draft directory}"
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
for film in "$@"; do
    case "$film" in
        decide|talk-to-it) ;;
        *) echo "Pass decide or talk-to-it" >&2; exit 1 ;;
    esac
    npm run render -- "$film" "$OUT/$film.mp4" --codec=h264 --crf=15 --pixel-format=yuv420p \
        --browser-executable="$chrome" --chrome-mode=chrome-for-testing --concurrency=6 \
        --image-format=jpeg --jpeg-quality=98 --muted --overwrite
    npm run still -- "$film" "$OUT/$film.png" --frame=78 --overwrite \
        --browser-executable="$chrome" --chrome-mode=chrome-for-testing
    ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,duration,nb_frames "$OUT/$film.mp4"
done
