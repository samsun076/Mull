# Mull

Mull over any video: read it, ask it, and decide if it's worth watching. Paste a YouTube link and get a clean
Transcript, a Summary and a Chat about it, then watch the good part or take the TL;DR. Runs on your Mac.

## Install

Needs a Mac with Apple Silicon (M1 or newer) and macOS 15 or newer. Paste this line into Terminal:

```sh
curl -LsSf https://raw.githubusercontent.com/samsun076/Mull/main/install.sh | sh
```

It installs [uv](https://docs.astral.sh/uv/) if you don't have it, then Mull. No admin password, Homebrew, Xcode or Node needed.

Then open **Mull** from Spotlight. You can keep it in your Dock. It opens in its own window if you have Chrome or Edge, otherwise in a browser tab. Closing the window doesn't stop it, so Videos keep processing; it quits by itself after 30 minutes with no window open and nothing to do.

## Update

```sh
uv tool upgrade mull-app
```

## Note

You are responsible for what you download. Mull doesn't condone breaking YouTube's terms or copyright law.

## Licence

Mull is free and open source under the MIT licence: see [`LICENSE`](LICENSE). The software, models and data it uses or downloads keep their own licences, listed with their credits in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

## History

Mull was called Pod_Convo until December 2026. Installing Mull removes the old Pod_Convo app and command, and on its first start Mull moves Pod_Convo's settings and Videos to its own folders (`~/Library/Application Support/Mull/` and `~/Mull/`).
