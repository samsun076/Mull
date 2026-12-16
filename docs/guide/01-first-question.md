# Install Mull and ask your first question

<!-- Video 01 goes here. -->

Set up Mull and ask about your first Video. You’ll need an Apple Silicon Mac (M1 or newer), macOS 15 or later and about 4 GB free to install.

1. Open **Terminal**. Paste this line and press Return. It checks your Mac, installs uv if needed and adds Mull to your Applications folder. You won’t need an admin password.

   ```sh
   curl -LsSf https://raw.githubusercontent.com/samsun076/Mull/main/install.sh | sh
   ```

2. Press **⌘Space**, type **Mull** and press Return. Mull opens in its own window with Chrome or Edge, otherwise in a browser tab. Setup appears once. **Tools** are included. Under **Models**, Mull downloads about 1.1 GB for speech and Speaker labels, including a small helper.
3. Check **AI** for Claude Code or Codex. If neither is installed, click **Copy**, run the Claude Code command in Terminal and click **Check again**. If you see **Sign in**, click it and finish in Terminal. Mull checks again automatically. The API key option isn’t available yet.

![Setup shows Tools, Models and Claude ready, with Go to Home below.](img/setup.png)

4. Click **Go to Home** even if the download is still running. Copy a link to one public YouTube Video and press **⌘V** anywhere on Home. Or type the link and click **Add**. Start with English. Mull accepts other languages, but the Transcript may be rough.
5. Click **Open it** in the Added notice or **Open it now** on the first card. This opens the Video’s Hub. The player is on the left and Chat is on the right.
6. Once the Transcript is complete, click a Starter question to send it immediately. Or type your own and press Return. You can ask while the Summary is still being written. Click **Keep** under an answer to save it.

![The Hub with three Starter questions above the Ask box, alongside the Video and Summary.](img/starters.png)

## Good to know

- Without an AI you can still read the Transcript and name Speakers. The Summary waits. Check **Settings → AI** later.
- Mull makes the Transcript on your Mac, then deletes the downloaded audio. Your AI receives Video details, Transcript text and questions. Summaries and Chats count toward your plan. [What leaves your Mac](../../README.md#privacy)
- Switching from Pod_Convo? Quit it first so Mull can move your settings and default library.

[All guides](README.md) · [Next up — Worth it?](02-worth-it.md)
