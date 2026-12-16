<p align="center">
  <img src="docs/readme/mull-icon.svg" width="112" height="112" alt="">
</p>

<h1 align="center">Mull</h1>

<p align="center">
  <b>Decide fast whether a video is worth your time, then watch the good part or take the TL;DR.</b><br>
  Paste a YouTube link. Mull makes your own Transcript, a Summary that opens with <b>Worth it?</b>, and a Chat with the
  video. It runs on your Mac and uses your own Claude or Codex login.
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#use-it">Use it</a> ·
  <a href="docs/guide/README.md">User guide</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#troubleshooting">Troubleshooting</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

![Mull's Home: Videos with their Worth it? verdicts](docs/readme/home.png)

![A Video's Hub: the video and its Summary, starting with Worth it?, on the left; a Chat with the video on the right](docs/readme/hub.png)

<p align="center">
  <img src="docs/readme/demo.gif" width="640" alt="Paste a link, read Worth it?, jump to the best part, ask the video a question and keep the answer">
</p>

## What it does

- **Paste any YouTube link**: a talk, a lecture, a podcast, an interview. Press ⌘V anywhere on Home.
- **Your own Transcript**, made on your Mac from the video's audio (never YouTube's captions), with who said what and
  a time on every paragraph.
- **A Summary that opens with Worth it?**: a TL;DR, who it's for, the best part to watch and a verdict
  (*TL;DR is enough*, *Watch the best part* or *Worth the full watch*). It shows a few minutes after you paste, even for a
  3‑hour video. Then key points, a topic timeline, the guests, what's mentioned and the best quotes.
- **Chat with the video.** Ask anything; every answer links to the moments it comes from. Click ▶ to hear it.
- **Keep the good answers.** Keep puts an answer, with its links, on the video's Kept tab.
- **Plain files you own.** Everything is saved as JSON and Markdown in `~/Mull/`, so it's yours even without the app.

## Why it's different

- **It runs on your Mac.** The audio and the Transcript are made and kept locally. No account, no server of ours.
- **It uses your own AI login.** Mull talks to the Claude Code or Codex you already use. No API keys, no extra bill:
  Summaries and Chats count against your Claude or ChatGPT plan like anything else you ask it.
- **It's free and open source** under the [MIT licence](LICENSE).

## Requirements

- A Mac with **Apple Silicon** (M1 or newer) and **macOS 15** or newer.
- About **4 GB of free disk space** to install: about 1.4 GB for Mull and its Python parts, 1.1 GB of models, plus
  uv's download cache. Keep **2 GB more free** while it works; Mull pauses below that.
- **Claude Code or Codex, signed in.** One is enough:
  - [Claude Code](https://code.claude.com/docs/en/setup) (sign in with your Claude account): run
    `curl -fsSL https://claude.ai/install.sh | bash`, then `claude` and sign in.
  - [Codex CLI](https://developers.openai.com/codex/cli) (sign in with your ChatGPT account): it needs Node.js and npm
    (get them from [nodejs.org](https://nodejs.org/)), then run `npm install -g @openai/codex` and `codex login`.

  You can install Mull first. Its Setup page checks for them and opens the sign-in for you.

## Install

Paste this line into Terminal:

```sh
curl -LsSf https://raw.githubusercontent.com/samsun076/Mull/main/install.sh | sh
```

It checks your Mac, installs [uv](https://docs.astral.sh/uv/) if you don't have it, then installs Mull with uv and
builds a small **Mull** app in `~/Applications`. No admin password, Homebrew, Xcode or Node needed. It takes a minute
or two.

Then open **Mull** from Spotlight (⌘Space, type Mull). You can keep it in your Dock. It opens in its own window if you
have Chrome or Edge, otherwise in a browser tab.

**The first time**, Mull shows a Setup page with three rows that turn green:

1. **Tools**: nothing to do.
2. **Models**: about 1.1 GB (speech-to-text, speaker labels and a small helper) starts downloading at once, with a
   progress bar. That's a few minutes on a fast connection, and it resumes if it's cut off.
3. **AI**: finds Claude Code or Codex and checks you're signed in. **Sign in** opens Terminal with the real
   `claude` or `codex` login.

You don't have to wait: **Go to Home** and paste a link. Videos wait in line until the models are in.

Closing the window doesn't stop Mull, so Videos keep processing. It quits by itself after 30 minutes with no window
open and nothing to do, or use **Settings › About › Quit Mull**.

## Use it

1. **Paste a YouTube link** into the box on Home, or press **⌘V** anywhere on Home. A card shows its progress: get the
   audio, make the Transcript, find who is speaking, write the Summary. A 1‑hour video takes a few minutes.
2. **Read the verdict.** The card's chip says *TL;DR is enough*, *Watch the best part* or *Worth the full watch*; hover
   it for the TL;DR. Open the video for the whole **Worth it?**.
3. **Jump to the good part.** Every **▶** time link plays the video right there, in the app.
4. **Ask the video** in the Chat on the right, or click a Starter question. Answers link to their moments.
5. **Keep** an answer you want to find again. It goes to the video's **Kept** tab, with its links.

⌘K searches every title and Transcript.

## Update

Mull looks for a newer version by itself. When there is one, the Settings gear gets a small orange dot. Open
Settings › About and click **Update and restart**. Mull updates, restarts, and the window reloads into the new version.
If a Video is being processed, it offers to update once it's done.

If the update fails, Mull keeps running the old version. You can always update by hand: paste the install line again.

```sh
curl -LsSf https://raw.githubusercontent.com/samsun076/Mull/main/install.sh | sh
```

Or, if you prefer uv: `uv tool upgrade mull-app --reinstall-package mull-app`. It may still print "Nothing to
upgrade" even though it did update. (A plain `uv tool upgrade mull-app` really doesn't update, because Mull's version
number doesn't change between updates.) After updating by hand, quit Mull from Settings › About and open it again.

## Where your files live

| What | Where |
|---|---|
| Your Videos: Transcripts, Summaries, Chats, Kept answers | `~/Mull/<Channel>/<date> <title> [<video id>]/` (change it in Settings › Storage) |
| Settings, models, the log (`server.log`) | `~/Library/Application Support/Mull/` |
| The app you open | `~/Applications/Mull.app` |
| The `mull` command | `~/.local/bin/mull` (installed by uv) |

Each Video's folder has JSON files for the app and a Markdown twin of each for you (`transcript.md`, `summary.md`,
`kept.md`, one per Chat), with time links that open YouTube at that second. The audio is deleted once the Transcript
is done.

## Uninstall

Quit Mull first (Settings › About › Quit Mull). Then, in Terminal:

```sh
uv tool uninstall mull-app
rm -rf ~/Applications/Mull.app
rm -rf ~/Library/Application\ Support/Mull
```

That removes the app, the command, your settings and the models. **Your Videos stay** in `~/Mull/`; drag that folder to
the Trash if you don't want them either. To free about 1.4 GB more, you can also run `uv cache clean` (uv's download
cache). uv itself stays; see
[uv's uninstall guide](https://docs.astral.sh/uv/getting-started/installation/#uninstallation) to remove it.

## Privacy

There is **no telemetry**: Mull sends no analytics, crash reports or usage data anywhere.

- **Stays on your Mac:** the audio, speech-to-text, speaker labels and every file Mull writes.
- **Goes to YouTube:** the link you paste (to fetch the video's details, thumbnail and audio) and, in the Hub, YouTube's
  own embedded player.
- **Goes to your AI** (Anthropic through Claude Code, or OpenAI through Codex): the video's title, channel and
  description, its Transcript, its Summary and your Chat questions, to write the Summary, guess speaker names and
  answer you. Your AI's own terms apply. Mull runs it in a clean room: no tools (Codex: a read-only shell in the Video's folder), and none of your own `CLAUDE.md`,
  `AGENTS.md`, hooks, plugins or MCP servers.
- **Other downloads:** the models (from Hugging Face) and the speaker-label helper (from this repo's GitHub releases)
  on first run; a daily check for a newer YouTube downloader (yt-dlp, from PyPI); and ad-break hints from
  [SponsorBlock](https://sponsor.ajay.app/), asked by the first characters of a hash of the video id, so SponsorBlock
  can't tell which video it was.

## Troubleshooting

**A link is refused** (a red line under the paste box, and no card). Mull can't get private, removed, members-only or
age-restricted videos, because it never signs in to YouTube. It takes one video at a time, not a playlist or a
channel, and a live stream only once it has finished.

**"YouTube blocked the download."** YouTube sometimes asks for a bot check. Mull updates its downloader and tries again
by itself; if that fails too, wait a while, then press **Retry**.

**"Claude is signed out."** (a banner) or **"Your Summary is waiting for Claude."** The Transcript is still made, and
the Summary waits. Press **Sign in** (it opens Terminal with the real login); once you're signed in, the Summary
carries on by itself. At a usage limit, the Summary tab says something like **"Claude's limit resets at 4 pm. Your Summary
will continue then."**, and it does.

**In Chat: "Claude isn't signed in. Sign in, then send again."** or **"Claude hit its usage limit. … Ask again
then."** Chat doesn't carry on by itself: sign in (or wait for the limit to reset), then send your question again.
With Codex, these say Codex instead of Claude.

**"Your Mac is almost full."** Mull pauses when less than 2 GB is free. Free up some space; it checks again every
minute and carries on.

**It's slow on a 3‑hour video.** Making the Transcript takes a few minutes and the full Summary a few more, but
**Worth it?** comes first, a few minutes after you paste. Chat opens as soon as the Transcript is done. Mull works on
one video at a time, in the order you pasted them.

**I used Pod_Convo.** Mull is its new name. The install line removes the old Pod_Convo app and command, and the first
time Mull starts it moves your Pod_Convo settings and Videos to `~/Library/Application Support/Mull/` and `~/Mull/`.
Nothing is copied or deleted. If Pod_Convo is still running, Mull leaves its folders alone until it has stopped.

**Something else.** Settings › Storage › **Open log folder** shows `server.log`. Please attach it when you
[open an issue](https://github.com/samsun076/Mull/issues).

## For developers

The dev setup (uv, npm, tests and debug switches) is in [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Licence and credits

Mull is free and open source under the MIT licence: see [`LICENSE`](LICENSE). The software, models and data it uses or
downloads keep their own licences, listed with their credits in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

You are responsible for what you download. Mull doesn't condone breaking YouTube's terms or copyright law.

The screenshots show episodes of NASA's *Houston We Have a Podcast* (a US government work). The demo GIF shows
[“PyCon Austria 2025: Christian Leitold: combine Python, physics, & art to create pretty pictures”](https://www.youtube.com/watch?v=LR5QNrIfub8)
by PyCon Austria, presented by Christian Leitold, under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); Boltzmann drawing by Bernhard Reischl.

## History

Mull was called Pod_Convo until December 2026. Installing Mull removes the old Pod_Convo app and command, and on its
first start Mull moves Pod_Convo's settings and Videos to its own folders (`~/Library/Application Support/Mull/` and
`~/Mull/`).
