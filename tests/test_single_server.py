"""The real `mull` command, run as its own process. Its one network edge (the yt-dlp update through
uv) is faked with `fake_uv`."""

import json
import os
import signal
import socket
import subprocess
import sys
import time

import httpx
import pytest

from mull.server import COOKIE


@pytest.fixture
def run(settings_dir, free_port, fake_uv):
    """Runs `mull` (temp settings folder, a free port, fake uv). Stops what it started."""
    env = os.environ | {"MULL_SETTINGS_DIR": str(settings_dir), "MULL_PORT": str(free_port)}
    started: list[subprocess.Popen] = []

    def start() -> subprocess.Popen:
        process = subprocess.Popen([sys.executable, "-m", "mull"], env=env, text=True,
                                   stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        started.append(process)
        opening = process.stdout.readline()
        if "Mull is running" in opening:
            process.opening_url = opening.split("Open: ")[1].strip()
            wait_until_listening(free_port)
        return process

    yield start
    for process in started:
        if process.poll() is None:
            process.kill()
            process.wait()


def wait_until_listening(port: int) -> None:
    for _ in range(300):
        with socket.socket() as probe:
            if probe.connect_ex(("127.0.0.1", port)) == 0:
                return
        time.sleep(0.1)
    raise AssertionError("the server never listened")


def test_a_second_server_refuses_to_start(run, settings_dir):
    first = run()

    second = run()
    assert second.wait(30) != 0
    assert "already running" in second.stderr.read()
    assert first.poll() is None
    assert json.loads((settings_dir / "running.json").read_text())["pid"] == first.pid


def test_the_opening_url_carries_a_one_time_code_not_the_token(run, settings_dir):
    server = run()
    token = (settings_dir / "token").read_text().strip()
    assert (settings_dir / "token").stat().st_mode & 0o777 == 0o600
    assert "code=" in server.opening_url and token not in server.opening_url
    with httpx.Client(follow_redirects=True) as window:
        assert window.get(server.opening_url).status_code == 200
        assert window.cookies[COOKIE] == token


def test_an_open_window_keeps_working_after_a_clean_restart(run, settings_dir, fake_uv):
    first = run()
    token = (settings_dir / "token").read_text().strip()
    first.send_signal(signal.SIGTERM)
    assert first.wait(30) == 0
    assert not (settings_dir / "running.json").exists()  # a clean stop says so

    again = run()
    with httpx.Client(cookies={COOKIE: token}) as window:  # the cookie the window already holds
        assert window.get(again.opening_url.split("/open")[0] + "/api/problems").status_code == 200
    assert "pip install" in fake_uv.read_text()  # the yt-dlp update went to the fake, not the network


def test_quit_mull_stops_the_server(run, settings_dir):
    server = run()
    with httpx.Client(follow_redirects=True) as client:
        client.get(server.opening_url)
        base = server.opening_url.split("/open")[0]
        assert client.post(f"{base}/api/quit").status_code == 200
    assert server.wait(15) == 0
    assert not (settings_dir / "running.json").exists()


def test_the_mull_command_moves_pod_convos_folders_then_runs_on_them(tmp_path, free_port, fake_uv):
    home = tmp_path / "home"
    old = home / "Library" / "Application Support" / "Pod_Convo"
    old.mkdir(parents=True)
    (old / "settings.json").write_text(json.dumps({"models_ready": True}))
    (home / "Pod_Convo" / "Some Show").mkdir(parents=True)
    env = {key: value for key, value in os.environ.items() if key != "MULL_SETTINGS_DIR"}
    mull = subprocess.Popen([os.path.join(os.path.dirname(sys.executable), "mull")],
                            env=env | {"HOME": str(home), "MULL_PORT": str(free_port)},
                            text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    try:
        assert mull.stdout.readline().startswith("Mull is running. Open: ")
        wait_until_listening(free_port)
        settings_dir = home / "Library" / "Application Support" / "Mull"
        assert json.loads((settings_dir / "running.json").read_text())["pid"] == mull.pid
        assert json.loads((settings_dir / "settings.json").read_text())["episode_folder"] == str(home / "Mull")
        assert (home / "Mull" / "Some Show").is_dir() and not old.exists()
    finally:
        mull.kill()
        mull.wait()
