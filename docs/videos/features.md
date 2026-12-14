# What Mull does

Use the codes in the [series plan](plan.md) to find each feature’s guide. These are the controls and behaviours on `build/v1` at `03ba1d1`, checked against the running app and the code linked below. Names follow the [glossary](../../GLOSSARY.md). The [spec](../spec/v1.md) describes the design and the [API](../api.md) describes the data.

## A · Install and Setup

[Installer](../../install.sh) · [Launcher](../../src/mull/launcher.py) · [Setup](../../web/src/screens/Setup.tsx) · [Downloads](../../src/mull/models.py) · [Moving from Pod_Convo](../../src/mull/migrate.py)

- **A01** Paste the [install line](../../README.md#install) into Terminal on an Apple Silicon Mac with macOS 15 or newer and about 4 GB free.
- **A02** The installer checks the Mac, installs uv if needed and builds Mull in your Applications folder without an admin password.
- **A03** Moving from Pod_Convo brings your settings and default library with you once the old app has stopped.
- **A04** Open Mull from Spotlight or the Dock to start it or return to its existing window.
- **A05** Chrome or Edge gives Mull its own window, otherwise it opens in a browser tab.
- **A06** Setup appears once and checks Tools, Models and AI, with the tools already included.
- **A07** About 1.1 GB of models and the speaker helper download automatically with progress, an estimate, resume and Retry.
- **A08** Setup checks for Claude Code and Codex and shows whether you’re signed in.
- **A09** If neither is installed, copy the Claude Code install command, run it yourself and choose **Check again**.
- **A10** **Sign in** opens the AI’s own login in Terminal and Mull checks again automatically.
- **A11** **Go to Home** works immediately, so you can queue Videos while models download.
- **A12** Without an AI, you still get a Transcript and can name Speakers while automatic names and the Summary wait.
- **A13** Closing the window lets work continue, and Mull quits after 30 minutes idle with no window open.
- **A14** The [uninstall steps](../../README.md#uninstall) remove Mull and its settings while leaving your Video library in place.
- **A15** In Terminal, `mull` starts the server and prints a private opening link, `mull open` opens the app and `mull make-launcher` rebuilds the launcher.

## B · Add a Video and follow its progress

[Home](../../web/src/screens/Home.tsx) · [Link checks](../../src/mull/youtube.py) · [Queue](../../src/mull/line.py) · [Processing](../../src/mull/steps.py) · [Notices](../../web/src/components/EpisodeToast.tsx)

- **B01** Paste one YouTube Video link anywhere on Home with ⌘V, or type it into the box and press Return or **Add**.
- **B02** Watch links, shortened links, Shorts, embeds and finished live recordings work, including a single watch link with a playlist attached.
- **B03** A playlist alone, a Channel or an unsupported link gets an explanation under the box and no card.
- **B04** Private, removed, members-only, age-restricted, upcoming and still-live Videos can’t be added.
- **B05** A duplicate opens the existing Hub with **Already in your library**.
- **B06** For a Video longer than six hours, choose **Add** again or **Cancel** before work begins.
- **B07** A Video marked as another language gets an English accuracy warning and still joins the queue.
- **B08** **Added** keeps you on Home with **Open it** as a shortcut to the Hub.
- **B09** Paste more links to queue Videos in order, one at a time, with the Mac kept awake during processing.
- **B10** Follow audio, Transcript, Speaker labels and Summary on the card or see the steps and time estimates in the Hub.
- **B11** Mull makes the Transcript from audio on your Mac, then removes the downloaded audio once the Transcript is complete.
- **B12** The Default AI writes **Worth it?** first so the verdict can appear before the rest of the Summary.
- **B13** While waiting, read the description or play a YouTube chapter from the Hub if the Video has them.
- **B14** In-app notices tell you when Chat opens, a Video is ready or a step fails, with a shortcut to that Video.
- **B15** Before the Transcript is complete, **Cancel** in the Hub stops work and moves the Video folder to the Trash.
- **B16** After a restart Mull resumes at the next unfinished step, including the rest of a partially written Summary.
- **B17** **Retry** on a failed card or in its Hub resumes the failed step at the back of the queue.
- **B18** If the internet drops during audio retrieval, the Video can wait for the connection and resume automatically.
- **B19** Mull checks its downloader at startup up to once a day and tries an update and another download before reporting a block.
- **B20** Below 2 GB free, the queue pauses and checks every minute, or you can free space and choose **Check again**.
- **B21** App-wide problems appear in a banner with the action to take, while **Show details** and **Copy** expose available error text.
- **B22** After Mull stops, reopen it from the launcher and windows left open reconnect automatically.
- **B23** If speech recognition fails, Mull tries a backup engine and may download an extra model.

## C · Home, Shelves and search

[Library order](../../web/src/lib/library.ts) · [Grid](../../web/src/components/Shelf.tsx) · [List](../../web/src/components/ListView.tsx) · [Stamps](../../web/src/components/Verdict.tsx) · [Margins](../../web/src/components/Margins.tsx) · [Search](../../src/mull/search.py)

- **C01** Empty Home explains the three steps from link to Chat.
- **C02** The first Video gets a large progress card, **Open it now**, waiting tips and a check of your AI, folder and models.
- **C03** **Start here** offers a ready Video, or one in progress, until you’ve opened one.
- **C04** **Pick up where you left off** shows the last Video you opened, its length, Chat and Kept counts, and a recent Recap when available.
- **C05** **In the works** groups working, waiting, queued and failed Videos with their current status.
- **C06** **Ready for you** lists finished Videos you haven’t opened since they became ready, even if you looked earlier.
- **C07** **New** marks a Video that finished while all windows were closed.
- **C08** Switch between **Grid** and **List** and Mull remembers the choice in this browser.
- **C09** Grid gives each Channel a horizontally scrolling Shelf, including work in progress, with newest additions first.
- **C10** **More from** opens the Channel on YouTube or searches for it there.
- **C11** List puts Channels beside compact rows with status, verdict, length, date added and last opened.
- **C12** Pick a Channel by name and count, or choose **All** or **All Videos** to clear the filter.
- **C13** **Worth watching** filters Shelves or List to full-watch and Best part verdicts and appears only when there’s a match.
- **C14** The orange star means **Worth the full watch**, shown as **Full watch** or **Worth it** on smaller thumbnails.
- **C15** A time stamp means **Watch the best part** and clicking it opens the Hub playing there with the Transcript in view.
- **C16** The quiet **TL;DR** stamp means **TL;DR is enough** and is omitted on the small rows.
- **C17** Hover over a stamp or focus it with the keyboard to read the TL;DR without opening the Video.
- **C18** Click the card, its title or **Open Hub** to open the Video normally.
- **C19** At widths of 1,100 pixels or more, Home’s decorative Margins fill twelve starter tiles with recent saved thumbnails and respect reduced motion.
- **C20** A soft glow from a library thumbnail scrolls away with the heading.
- **C21** Use Home’s magnifier or ⌘K anywhere to search Video titles, Channels and Transcript lines, including work in progress.
- **C22** All your search words must match in any order, and results group by Video with up to twenty matching lines and a count of the rest.
- **C23** Select a result title for the Hub, a matching line to play it in the Transcript, or Escape to close search.

## D · The Hub, Transcript and Summary

[Hub](../../web/src/screens/Hub.tsx) · [Player](../../web/src/lib/player.ts) · [Transcript](../../src/mull/transcript.py) · [Speaker names](../../src/mull/names.py) · [Summary](../../web/src/components/SummaryView.tsx) · [Checks and versions](../../src/mull/summary.py)

- **D01** The Hub keeps the player and Chat side by side, with the Video’s title, Channel, date, length and Speakers above its tabs.
- **D02** Scroll under the fixed player and switch between **Summary**, **Transcript** and **Kept** with the sticky tabs.
- **D03** Drag the divider from 25% to 70% left width or double-click to restore 42%, and the browser remembers it.
- **D04** Use **Home** to return to the library or the gear to open Settings.
- **D05** Click a time chip to play from that moment without leaving the tab, or hover or focus for a quote where available.
- **D06** Read the Transcript as it fills in, with common fillers and stutters cleaned up and a start time on each paragraph.
- **D07** The Transcript highlights the current paragraph and a jump to a time brings the matching words into view.
- **D08** The AI guesses Speaker names and roles from the Video details and opening minutes, leaving uncertain names numbered.
- **D09** Choose **Looks right** to confirm guesses or **Edit** to name Speakers, clear a name or cancel changes.
- **D10** Give two Speakers the same name to merge their labels while keeping the original turns.
- **D11** Changed names carry through Speaker labels in the Summary, Chat, Kept answers and readable files, and the AI hears the changes on your next question.
- **D12** Expand a folded **Ad break** to read the words or play its grey **Ad** entry in the Topic timeline.
- **D13** **Not an ad** restores the passage across versions and offers **Rewrite Summary** to include it.
- **D14** **Worth it?** gives a verdict and reason, a TL;DR of up to three lines, who it’s for and a Best part when one stands out.
- **D15** **Best part** gives a time range, a reason to watch and a button that plays from its start.
- **D16** Read the Theme in one line and use the numbered Key points to play supporting moments.
- **D17** The Topic timeline gives each change of subject a title, time range, short explanation and play button.
- **D18** Hover over a Topic and click **Ask about this** to open a new Chat ready for a question about that stretch.
- **D19** **Guest** introduces guests using the Video’s own material.
- **D20** **Mentioned** puts guests’ work first, with time chips, links checked against the description and **Show more** or **Show less** for long lists.
- **D21** **Best quotes** pairs checked wording with the Speaker and a time chip, retaining the original spoken words.
- **D22** Short Videos can have fewer Key points, and the Summary hides parts that have no material.
- **D23** The footer shows which AI wrote the Summary and when.
- **D24** **Rewrite** makes a new Summary and Starter questions while the current version stays visible, including a way to add Worth it? to older Videos.
- **D25** **Older versions** lets you make either of two previous Summaries current again, including its verdict and Starter questions.
- **D26** The AI uses SponsorBlock hints to spot paid ads and Channel plugs, which Mull folds in the Transcript and excludes from Summary highlights.

## E · Chat and Kept answers

[Chat](../../web/src/components/ChatPane.tsx) · [Conversations](../../src/mull/chats.py) · [Time chips](../../src/mull/links.py) · [Kept answers](../../web/src/lib/kept.ts)

- **E01** Chat opens when the Transcript is complete, even while the Summary is still being written.
- **E02** In an empty Chat, click one of three Starter questions to send it immediately, with general questions available before the Summary.
- **E03** Type your question and click the arrow or press Return to send, using Shift-Return for a new line.
- **E04** Chat uses this Video’s Transcript, available Summary and other Chats’ Recaps, skipping marked Ad breaks unless you ask about them.
- **E05** Watch the status and answer appear as the AI works.
- **E06** Hover or focus a time chip for the Speaker and quote, then click it to check that passage in the player.
- **E07** Click a moment card below the answer to play the quoted line.
- **E08** **Keep** saves a copy of the question, answer, time links and Chat name for this Video.
- **E09** The **Kept** tab and top-bar count open the newest saved answers first, and the copies survive deleting the Chat.
- **E10** Click the filled **Kept** bookmark in the original Chat to let the saved copy go.
- **E11** **Copy** puts the answer text on the clipboard and **Retry** asks the same question again.
- **E12** Send follow-ups while an answer is coming in and they wait their turn in order.
- **E13** With the Ask box empty, **Stop** saves the words so far and **Force stop** appears if the AI keeps writing.
- **E14** Open the Chat name to switch Chats or start a **New Chat** with any configured AI, with the Default AI first.
- **E15** The header names the AI and each Chat keeps the one it started with.
- **E16** Rename a Chat from its first question or Topic title and its files and Kept entries follow the new name.
- **E17** Confirm **Delete** to move that Chat’s files to the Trash.
- **E18** Leaving a changed Chat creates a Recap you can preview by hovering or focusing its name in the menu.
- **E19** Hover the context ring for token use, watch for a large Transcript warning and see the ring turn red at 90%.
- **E20** At 80%, **Start fresh Chat** carries the Recap forward with the same AI and links back to the earlier Chat.
- **E21** A **Context compacted** line marks shortened context, and Mull uses the Recap if it can’t reopen an old AI session.
- **E22** Sign in again or wait for a usage limit to reset, then resend your Chat question while waiting Summaries resume automatically.
- **E23** If the Transcript won’t fit, choose a larger model in Settings or start a new Chat with another AI.

## F · Settings, storage and updates

[Settings](../../web/src/screens/Settings.tsx) · [AI choices](../../src/mull/settings.py) · [Storage](../../src/mull/library.py) · [Updates](../../src/mull/self_update.py)

- **F01** Open Settings from Home or a Hub, jump between sections on the left and let changes save automatically.
- **F02** **AI** shows download progress, installed logins, sign-in status and recovery actions.
- **F03** Choose Claude Code or Codex as the Default AI for automatic Speaker names, Summaries and new Chats.
- **F04** **Recommended** uses the AI’s own default model, and Claude also offers Opus, Sonnet and Haiku.
- **F05** Your login covers AI usage, and Video details, Transcript text and questions go to that AI while audio processing stays on the Mac.
- **F06** **Transcript** offers **Fast** by default or **Best** with a 4.3 GB download, progress and Retry for future Transcripts.
- **F07** Change the **Summary prompt** for future Summaries and Rewrites or **Reset to default** without changing the required parts.
- **F08** **Storage** shows the Video count and folder, normally `~/Mull/`, organised by Channel and Video.
- **F09** Each Video keeps local details and a thumbnail when available, plus JSON and readable Markdown for the Transcript, Summary, Chats and Kept answers.
- **F10** Open a Markdown time link outside Mull to play the Video on YouTube at that second.
- **F11** A complete Video folder copied into a Channel folder appears when Mull next scans the library.
- **F12** **Move…** takes a new folder path and asks before moving your Videos together once processing allows it.
- **F13** If a move fails Mull keeps the originals, and after a successful move it flags any old copies left behind.
- **F14** **Open log folder** reveals `server.log` in Finder for troubleshooting.
- **F15** Choose System, Light or Dark under **Look**, then preview Mist or Linen for whenever Mull is light.
- **F16** **About** lists the version, SponsorBlock credit and download responsibility notice.
- **F17** Mull checks on launch, every six hours and on opening Settings, with a dot on the gear when an update is available.
- **F18** **Update and restart** shows progress and reloads open windows into the new version.
- **F19** While a Video or Chat is busy, choose **Update when it’s done** or **Not now**.
- **F20** A failed check retries later, and a failed update keeps the running version with **Try again** and a copyable install line.
- **F21** An installed build shows its short commit when up to date, while a source build can show the install line instead.
- **F22** **Quit Mull** in About stops the app, including its background work.
- **F23** Mull runs locally without telemetry and uses YouTube’s embedded player to play the Video.

## G · Speaker helper

[Mac helper](../../src/mull/speakers.py) · [Terminal command](../../src/mull/cli.py) · [Swift implementation](../../helper/Sources/pod-convo-speakers/Helper.swift)

- **G01** Setup fetches and checks the speaker helper, which labels who spoke when locally without a separate account.
- **G02** The helper tries Nemotron 3 and can fall back to community-1, with Mull keeping up to eight Speakers and merging those with very little total speech.
- **G03** Run `mull speakers <audio-file>` in Terminal to inspect Speaker IDs, start and end times and the model used as JSON without adding a Video.

## Boundaries for filming

- **Setup follow-up** — **Use an API key instead** opens Settings, where both API rows are disabled and there is no key field. Only the two CLI logins are wired up in [the server](../../src/mull/server.py). Show a working login in guide 01.
- Choose an AI in the **New Chat** menu. The Ask box has no AI picker. **Ask about this** prepares a Chat and waits for a question.
- **Cancel** applies to unfinished Transcripts. There’s no in-app delete action for a completed Video or control to redo its Transcript. The Summary can be rewritten.
- Margins belong to Home. The faded pictures on Setup are its separate backdrop.
