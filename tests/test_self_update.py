"""Update and restart (spec §4, Updates): Mull notices a newer commit on main and updates itself in one click.
GitHub and uv are faked (conftest.FakeRelease); restarting is recorded, not done."""

import io
import shutil
import subprocess
import tarfile
from pathlib import Path

import httpx
import pytest

from conftest import INSTALLED
from test_line import wait_for

NEWER = "2222222bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"


@pytest.mark.parametrize("latest, offline, state", [
    (NEWER, False, "available"),
    (INSTALLED, False, "up_to_date"),
    (INSTALLED, True, "check_failed"),
])
def test_mull_checks_main_for_a_newer_commit_when_it_starts(start_server, release, latest, offline, state):
    release.latest_commit, release.offline = latest, offline
    app, base = start_server()
    client = _client(app, base)

    wait_for(lambda: client.get("/api/update").json()["state"] == state)
    shown = client.get("/api/update").json()
    assert shown["commit"] == "1111111"
    assert shown["latest"] == ("2222222" if state == "available" else None)


def test_opening_about_checks_again(start_server, release):
    app, base = start_server()
    client = _client(app, base)
    wait_for(lambda: client.get("/api/update").json()["state"] == "up_to_date")

    release.latest_commit = NEWER
    assert client.post("/api/update/check").json()["state"] == "available"


def test_update_and_restart_upgrades_with_progress_then_restarts(start_server, release):
    release.latest_commit, release.held = NEWER, True
    app, base = start_server()
    restarts = _restarts(app)
    client = _client(app, base)
    wait_for(lambda: client.get("/api/update").json()["state"] == "available")

    assert client.post("/api/update", json={}).json()["state"] == "updating"
    wait_for(lambda: client.get("/api/update").json()["progress"] == "Downloading the new version…")
    assert not restarts

    release.go.set()
    wait_for(lambda: restarts)
    assert client.get("/api/update").json()["state"] == "restarting"
    assert release.upgrades == 1


def test_a_failed_update_keeps_this_version_running_and_says_why(start_server, release):
    release.latest_commit, release.error = NEWER, "error: Failed to fetch: github.com"
    app, base = start_server()
    restarts = _restarts(app)
    client = _client(app, base)
    wait_for(lambda: client.get("/api/update").json()["state"] == "available")

    client.post("/api/update", json={})
    wait_for(lambda: client.get("/api/update").json()["state"] == "failed")
    assert "Failed to fetch" in client.get("/api/update").json()["details"]
    assert not restarts

    release.error = None  # Try again
    client.post("/api/update", json={})
    wait_for(lambda: restarts)


def test_an_update_waits_for_a_video_being_processed_when_asked_to(start_server, release):
    release.latest_commit = NEWER
    app, base = start_server()
    restarts = _restarts(app)
    client = _client(app, base)
    wait_for(lambda: client.get("/api/update").json()["state"] == "available")
    client.post("/api/episodes", json={"link": "https://youtu.be/1bR0gtecoHU"})  # In line

    refused = client.post("/api/update", json={})
    assert refused.status_code == 409
    assert refused.json()["detail"] == "A Video is being processed."

    waiting = client.post("/api/update", json={"when_done": True}).json()
    assert (waiting["state"], waiting["busy"]) == ("waiting", "A Video is being processed.")
    assert release.upgrades == 0

    client.post("/api/episodes/1bR0gtecoHU/cancel")
    wait_for(lambda: restarts)
    assert release.upgrades == 1


def _restarts(app) -> list:
    """Restarting is the server's own (`mull` restarts itself in place): here it is only counted."""
    restarts = []
    app.state.restart = lambda: restarts.append(1)
    return restarts


def _client(app, base) -> httpx.Client:
    """A window on a server started in the test (after the fake release is set up): it holds the token cookie."""
    client = httpx.Client(base_url=base)
    client.get(f"/open?code={app.state.codes.new()}")
    return client


def test_the_install_lines_archive_says_which_commit_it_was_built_from(tmp_path):
    """GitHub makes the install line's archive with `git archive`, which fills in commit.txt (export-subst)."""
    root = Path(__file__).parent.parent
    repo = tmp_path / "repo"
    (repo / "src" / "mull").mkdir(parents=True)
    shutil.copy(root / ".gitattributes", repo)
    shutil.copy(root / "src" / "mull" / "commit.txt", repo / "src" / "mull")
    git = ["git", "-C", str(repo), "-c", "user.name=Test", "-c", "user.email=test@example.com"]
    subprocess.run(["git", "init", "-q", str(repo)], check=True)
    subprocess.run([*git, "add", "."], check=True)
    subprocess.run([*git, "commit", "-qm", "A build"], check=True)
    commit = subprocess.run([*git, "rev-parse", "HEAD"], check=True, capture_output=True, text=True).stdout.strip()

    archive = subprocess.run([*git, "archive", "HEAD"], check=True, capture_output=True).stdout
    with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
        assert tar.extractfile("src/mull/commit.txt").read().decode().strip() == commit
