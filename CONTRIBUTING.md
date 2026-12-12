# Contributing to Mull

Thanks for helping. This page is for people who want to change Mull's code. If you just want to use it, the
[README](README.md) is all you need.

Mull is a small local web app: a Python back end (FastAPI) serves a prebuilt React front end on `127.0.0.1`.
What it should do is written down in [`docs/spec/v1.md`](docs/spec/v1.md), and the words it uses (Episode,
Transcript, Summary, Worth it?, Kept answer…) are defined in [`GLOSSARY.md`](GLOSSARY.md). On screen, a Show is called
a **Channel** and an Episode a **Video**; the code and the spec keep Show and Episode.

## What you need

- An Apple Silicon Mac with macOS 15 or newer (the speech and speaker-label engines are Mac-only for now).
- [uv](https://docs.astral.sh/uv/) for the Python side.
- [Node.js](https://nodejs.org/) 20.19+ or 22.12+, only if you change the web app in `web/`.
- A signed-in [Claude Code](https://code.claude.com/docs/en/overview) or
  [Codex](https://developers.openai.com/codex/cli) CLI, to see Summaries and Chat working.

## Where things are

| Path | What it is |
|---|---|
| `src/mull/` | The Python back end. `cli.py` is the `mull` command, `server.py` builds the app. |
| `src/mull/static/` | The **built** web app. Made by `npm run build` and committed, so installing needs no Node. Never edit it by hand. |
| `web/` | The web app's source: React + Vite + TypeScript + Tailwind + shadcn/ui. |
| `web/src/theme.css` | The one theme file: every colour, font, size and spacing, light and dark. |
| `docs/api.md` | Every endpoint. The web app uses only these. |
| `helper/` | The Swift speaker-label helper (FluidAudio). CI builds and releases it. |
| `tests/` | Back-end tests (pytest). Front-end tests sit next to the code in `web/src/` (vitest). |
| `install.sh` | The one-line installer from the README. |
| `THIRD_PARTY_NOTICES.md` | Licences of what Mull ships or downloads. |

## Run it from source

```sh
uv run mull
```

It prints a URL; open it (that link sets the login cookie). This uses your real Mull folders, so to try things
without touching them, give it a throwaway settings folder and port:

```sh
mkdir -p /tmp/mull-dev
echo '{"episode_folder": "/tmp/mull-dev/Mull"}' > /tmp/mull-dev/settings.json
MULL_SETTINGS_DIR=/tmp/mull-dev MULL_PORT=47480 uv run mull
```

The first start downloads the models (about 1.1 GB) into `<settings folder>/models/`.

## Change the web app

```sh
cd web
npm install        # first time only
npm run dev        # hot reload; it doesn't talk to a server, so build to see it in the real app
npm run build      # typechecks, then writes src/mull/static/
npm run lint
```

Commit the built `src/mull/static/` together with the source change.

Styling rule: no raw colours or pixel sizes in components. Add a token to `web/src/theme.css` and use its Tailwind
name.

## Test

```sh
scripts/test.sh    # pytest, then vitest
```

- Write small behaviour tests through public interfaces. Fake only the outer edges (YouTube, the speech and
  speaker-label engines, the AI CLIs, the network). pytest and vitest only.
- Back-end tests run a real server on `127.0.0.1` (see `tests/conftest.py`).
- Tests never touch your real Mull data or your CLI logins: use temp folders.

### Debug switches

These environment variables are only for tests and for trying things by hand. Users never need them, and app code
must not depend on them.

| Kind | Variable | What it does |
|---|---|---|
| Where things live | `MULL_SETTINGS_DIR` | Use this settings folder instead of `~/Library/Application Support/Mull/`. |
| | `MULL_PORT` | Listen on this port instead of 47474. |
| | `MULL_BROWSER_ARGS` | Extra arguments for the browser that shows the app window. |
| | `MULL_HELPER_URL` | Fetch the speaker-label helper from somewhere else. |
| | `MULL_SOURCE` | `install.sh` installs from this folder or archive URL instead of GitHub. |
| Make things fail | `MULL_FAIL_SPEECH=1` | The main speech-to-text engine fails, so the fallback runs. |
| | `MULL_FAIL_NEMOTRON=1` | The main speaker-label model fails, so community-1 runs. |
| | `MULL_FAIL_SUMMARY=1` | Every Summary fails as bad output (no AI is asked). |
| | `MULL_FAIL_MODELS=1` | Every model download fails. |
| | `MULL_FREE_GB_FILE=<file>` | Pretend the Mac has as many GB free as that file says. |
| Make things quicker | `MULL_FRESH_AT_PERCENT` | Offer **Start fresh Chat** at this % of context (default 80). |
| | `MULL_CHAT_IDLE_SECONDS` | Stop an idle Chat helper sooner. |
| | `MULL_CODEX_LINGER_SECONDS` | Stop the shared Codex app-server sooner. |
| | `MULL_SUMMARY_SECONDS` | Give up on one try at the Summary sooner (default 600). |
| | `MULL_DISK_CHECK_SECONDS` | Re-check free disk space sooner. |
| | `MULL_MODEL_RETRY_SECONDS` | Retry a failed model download sooner. |

## Try the installer

Always in a throwaway `HOME`, so it never touches your own install:

```sh
HOME=$(mktemp -d) MULL_SOURCE=$PWD sh install.sh
```

It builds `~/Applications/Mull.app` (the launcher, which runs `mull open`) inside that temp `HOME`.

You can also install your working copy like a user: `uv tool install .` (package `mull-app`), then run `mull`.

## The speaker-label helper

```sh
cd helper && swift build -c release --arch arm64
mull speakers <audio file>      # downloads the pinned helper and prints who spoke when
```

A new helper version: bump it in `src/mull/speakers.py`, push a `helper-v<version>` tag (CI builds and releases it with
a checksum), then pin the release's sha256 in `speakers.py`.

## Icons

`scripts/make-icon.sh` (macOS `sips` + `iconutil`) turns `docs/design/icon/mulled/` into `src/mull/Mull.icns` (the
launcher's icon), `web/public/favicon.svg` and `web/src/assets/mark.svg`. Then build the web app and commit both.

## Rules worth knowing

- Every new endpoint goes in `docs/api.md` in the same change.
- Every request needs the token cookie and Mull's own Host and Origin. Keep tokens out of logs.
- Mull uses the user's own `claude` or `codex` in a clean room: no tools (Codex: a read-only shell in the Video's folder), none of their `CLAUDE.md`, hooks, plugins or
  MCP servers, and API keys stripped from its environment. Keep it that way.
- The repo is public: no secrets, tokens or personal data in commits, issues or logs.
