#!/bin/sh
# Installs Mull on an Apple Silicon Mac. Paste this one line into Terminal:
#
#   curl -LsSf https://raw.githubusercontent.com/samsun076/Mull/main/install.sh | sh
#
# It never starts with git or python3: on a fresh Mac both pop up the Xcode tools installer.
# uv brings everything else (Python, yt-dlp, Deno, ffmpeg). No admin rights needed.
# Mull used to be called Pod_Convo: its old launcher and command are removed after Mull is in. Its data is left
# alone here; Mull moves it to its own folders on its first start.
#
# For testing only: MULL_SOURCE installs from another place (a folder, or an archive URL).
set -eu

source="${MULL_SOURCE:-https://github.com/samsun076/Mull/archive/refs/heads/main.tar.gz}"

# hw.optional.arm64 is 1 on Apple Silicon, even when Terminal runs under Rosetta.
if [ "$(uname -s)" != Darwin ] || [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" != 1 ]; then
  echo "Mull needs a Mac with Apple Silicon (M1 or newer), so nothing was installed."
  exit 1
fi
macos="$(sw_vers -productVersion)"
if [ "${macos%%.*}" -lt 15 ]; then
  echo "Mull needs macOS 15 or newer (this Mac has $macos), so nothing was installed."
  exit 1
fi

export PATH="$HOME/.local/bin:$PATH"
if ! command -v uv >/dev/null 2>&1; then
  echo "Installing uv (it installs and runs Mull)…"
  curl -LsSf https://astral.sh/uv/install.sh | sh
fi

echo "Installing Mull…"
uv tool install --force --python 3.12 "mull-app @ $source"

"$(uv tool dir --bin)/mull" make-launcher

# The app's old name: its launcher and command go (its Videos and settings stay; Mull moves them when it starts).
rm -rf "$HOME/Applications/Pod_Convo.app"
if uv tool list 2>/dev/null | grep -q '^pod-convo'; then
  uv tool uninstall pod-convo >/dev/null 2>&1 || true
fi

echo "Mull is installed. Open it from Spotlight: type Mull. You can keep it in your Dock."
