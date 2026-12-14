"""`mull`: start the local server and print the opening URL.

`mull open` is what the Mull launcher app runs; `mull make-launcher` builds that app.
`mull speakers <audio>` runs the speaker-label helper on an audio file and prints who spoke when (for checking).
"""

import json
import os
import signal
import socket
import sys
import threading
from pathlib import Path

import uvicorn

from mull import launcher, migrate, settings, speakers
from mull.instance import Instance
from mull.server import create_app

HOST = "127.0.0.1"
PORT = 47474  # one fixed port; MULL_PORT overrides it for development only
IDLE_CHECK_SECONDS = 30
OPENING_CODE_SECONDS = 600


def main() -> None:
    port = int(os.environ.get("MULL_PORT", PORT))
    # Development and testing only: use another settings folder instead of the real one.
    given = os.environ.get("MULL_SETTINGS_DIR")

    def settings_dir() -> Path:
        # Mull was Pod_Convo: when it starts, its folders move to Mull's once (the old one stays in use if that fails).
        return Path(given) if given else migrate.move_old_data(Path.home())

    command = sys.argv[1:]
    if command == ["open"]:
        launcher.open_app(settings_dir(), port)
    elif command == ["make-launcher"]:  # run by the install line: it never moves the user's data
        print(f"Made {launcher.make_launcher(Path(sys.argv[0]).absolute())}")
    elif len(command) == 2 and command[0] == "speakers":
        print(json.dumps(speakers.HelperEngine(settings_dir()).label(Path(command[1])), indent=1))
    elif not command:
        serve(settings_dir(), port)
    else:
        sys.exit("Usage: mull")


def serve(settings_dir: Path, port: int) -> None:
    instance = Instance(settings_dir)
    if not instance.claim():
        sys.exit("Mull is already running.")
    server: _Server | None = None
    restarting = threading.Event()
    try:
        with socket.socket() as probe:
            if probe.connect_ex((HOST, port)) == 0:
                sys.exit(f"Port {port} is already in use by another program.")
        app = create_app(token=instance.token(), port=port, settings_dir=settings_dir)
        # The URL carries a one-time code (good for 10 min), never the lasting token.
        code = app.state.codes.new(seconds=OPENING_CODE_SECONDS)
        print(f"Mull is running. Open: http://{HOST}:{port}/open?code={code}", flush=True)
        server = _Server(app, uvicorn.Config(
            app,
            host=HOST,
            port=port,
            access_log=False,  # keep opening codes out of logs
            log_level="warning",
            timeout_graceful_shutdown=2,
        ))

        def quit_now() -> None:  # Settings › Quit Mull
            server.should_exit = True

        app.state.quit = quit_now

        def restart_now() -> None:  # Update and restart: the new version is installed
            restarting.set()
            server.should_exit = True

        app.state.restart = restart_now

        def quit_when_idle() -> None:
            stop = threading.Event()
            while not stop.wait(IDLE_CHECK_SECONDS):
                if app.state.idle.should_quit():
                    server.should_exit = True
                    return

        threading.Thread(target=quit_when_idle, name="idle", daemon=True).start()
        instance.announce(port)
        # uvicorn re-sends a stop signal to itself once it has shut down; exit through `finally` instead.
        signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
        server.run()
    finally:
        instance.release(windows_open=server.windows_at_stop if server else 0)
    if restarting.is_set():
        # Start again in place (same process, same log), now running the new version. Open windows reconnect and
        # reload by themselves; the page is never cached, so they show the new build.
        os.execv(sys.executable, [sys.executable, "-m", "mull"])


class _Server(uvicorn.Server):
    """uvicorn's server, which notes how many windows were open when it stopped, and ends their
    live-updates streams first so the stop doesn't wait on them."""

    def __init__(self, app, config: uvicorn.Config) -> None:
        super().__init__(config)
        self._events = app.state.events
        self.windows_at_stop = 0

    async def shutdown(self, sockets=None) -> None:
        self.windows_at_stop = self._events.listeners()
        self._events.close()
        await super().shutdown(sockets)
