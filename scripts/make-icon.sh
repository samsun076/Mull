#!/bin/sh
# Builds Mull's icons from the Mulled drawings in docs/design/icon/mulled/, with macOS's own sips and iconutil.
#   src/mull/Mull.icns         the app icon (the launcher puts it in Mull.app): icon-16.svg at 16 px, icon-32.svg at 32
#                              and 64 px, icon.svg from 128 px up
#   web/public/favicon.svg     the browser-tab icon
#   web/src/assets/mark.svg    the top-bar mark next to the word "Mull"
# Run it after changing a drawing, then `cd web && npm run build`, and commit what changed.
set -eu
cd "$(dirname "$0")/.."
art=docs/design/icon/mulled
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
set="$work/Mull.iconset"
mkdir "$set"
png() { sips -s format png -z "$2" "$2" "$art/$1" --out "$set/$3" >/dev/null; }
png icon-16.svg 16 icon_16x16.png
png icon-32.svg 32 icon_16x16@2x.png
png icon-32.svg 32 icon_32x32.png
png icon-32.svg 64 icon_32x32@2x.png
for size in 128 256 512; do
  png icon.svg "$size" "icon_${size}x${size}.png"
  png icon.svg "$((size * 2))" "icon_${size}x${size}@2x.png"
done
iconutil -c icns "$set" -o src/mull/Mull.icns
mkdir -p web/public web/src/assets
cp "$art/favicon.svg" web/public/favicon.svg
cp "$art/mark.svg" web/src/assets/mark.svg
echo "Made src/mull/Mull.icns, web/public/favicon.svg and web/src/assets/mark.svg"
