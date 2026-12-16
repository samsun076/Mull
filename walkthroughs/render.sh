#!/bin/sh
# Run inside the edit directory. Keep the previous review files until their replacements have decoded.
set -eu
: "${OUT:?Set OUT to your private draft directory}"
: "${T:?Set T to the temporary workspace}"
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
stage=$(mktemp -d "$OUT/.render.XXXXXXXX")
trap 'rm -r "$stage"' EXIT
for film in "$@"; do
    case "$film" in
        worth-it|talk-to-it) ;;
        *) echo "Pass worth-it or talk-to-it" >&2; exit 1 ;;
    esac
    npm run render -- "$film" "$stage/picture.mp4" --codec=h264 --crf=15 --pixel-format=yuv420p \
        --browser-executable="$chrome" --chrome-mode=chrome-for-testing --concurrency=8 \
        --image-format=jpeg --jpeg-quality=98 --muted --overwrite
    npm run still -- "$film" "$stage/$film.png" --frame=78 --overwrite \
        --browser-executable="$chrome" --chrome-mode=chrome-for-testing
    ffmpeg -loglevel error -i "$stage/picture.mp4" -i "$T/$film/master.m4a" -map 0:v -map 1:a \
        -c copy -movflags +faststart "$stage/$film.mp4"
    ffmpeg -xerror -v error -i "$stage/$film.mp4" -f null -
    ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,duration,nb_frames,channels "$stage/$film.mp4"
    cp "$film.vtt" "$stage/"
    mv "$stage/$film.mp4" "$stage/$film.png" "$stage/$film.vtt" "$OUT/"
done
