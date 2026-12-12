# Mull: icon ideas

Three directions for Mull's icon ("mull over any video"). Open `preview.html` in a browser to see each one at every size, in the Dock, in the top bar and as a favicon, in light and dark. It is self-contained and makes no network requests.

Each folder has:

- `icon.svg` is the macOS app icon on the 1024 px grid (an 824 px rounded square with room around it for the shadow).
- `mark.svg` is the small square next to the word "Mull" in the top bar (shown at 20 px).
- `favicon.svg` is the browser-tab icon (drawn for 16 and 32 px).
- Mulled only: `icon-16.svg` and `icon-32.svg` are the app icon redrawn for 16 and 32 px (crisp on the pixel grid; see "Mulled at small sizes" in `preview.html`). `scripts/make-icon.sh` builds the app's icons from this folder.

The colours are the app's accent orange (`#f04a24` / `#ff5c39`), fading to the logo's amber (`#ffb03a`), plus the dark UI (`#0a0a0b`).

## Directions

- **Thought** (`thought/`) is a thought cloud with a play triangle in it: you think a video over. **My favourite.** It reads best at 16 and 32 px, says "thinking about a video" at a glance, and looks nothing like YouTube (a cloud, not a rounded rectangle; orange, not red; a dark triangle, not a white one).
- **Moment** (`moment/`) is a speech bubble holding a video's timeline and playhead, on a dark tile: you talk about a moment in the video. It is the calmest of the three and ties to the ▶ time chips in Chat. At 16 px the timeline reads more like a slider.
- **Mulled** (`mulled/`) is a warm mug with a play triangle on it and steam rising: mull a video over, like mulled wine. It is the friendliest and most memorable. The steam is dropped in the favicon so it stays clear at 16 px.

Dropped while drawing: a play triangle whose corner was a speech bubble's tail (it was too close to a plain play button on a red-orange tile), and a bubble that curled into a spiral (at 16 px it read as a "P" or "@").

For the next ticket: macOS 26 also lets an app ship dark and tinted icon versions. Thought and Mulled would need a dark variant (dark tile, orange glyph); Moment already is one.

## Name check (2026-12-12)

| Where | What is there | Matters? |
|---|---|---|
| Mac apps | No Mac app called Mull found. The iPhone App Store has "Mull: Split Bills & Settle" (a bill-splitting app). | Low. Different field, and we don't ship on the App Store. |
| Mull, the mutation-testing tool (LLVM, `mull-project/mull`) | Well known among C/C++ developers. Its commands are `mull-runner-<llvm version>`, `mull-ir-frontend-<llvm version>` and `mull-reporter`, not a bare `mull`. | Low. No command clash; search results for "mull" will mix with it. |
| crates.io `mull` | An active Rust note-taking tool (a wiki in one plain-text file, last release Nov 2026). `cargo install mull` puts a `mull` command on the PATH. | Medium. The only real `mull` command clash, and only for people who installed it. |
| Mull browser (Android) | Divested Computing's Firefox fork; discontinued in Dec 2024. | Low. Gone, and on another platform. |
| PyPI `mull` | Taken: an empty placeholder (0.1.0, "Add your description here", Jan 2026). `mull-app` is free. | Medium. We cannot publish the Python package as `mull`. |
| npm `mull` | Taken: an empty 0.0.1 from 2022. | None. We don't publish to npm. |
| Homebrew `mull` | No formula or cask. | None. |
| GitHub `samsun076/Mull` | Free. | None. |

**Recommendation:** name the command `mull` and the Python package `mull-app`. Most people open Mull from its app icon, so the command is for the few who type it, and only people with the Rust notes tool would hit a clash. When the installer finds a different `mull` already on the PATH, it should say so. Nothing here is serious enough to change the name.
