"""The first start of Mull moves Pod_Convo's folders to Mull's, once, in a throwaway HOME. Nothing is ever deleted."""

import json
from pathlib import Path

import pytest

from mull import migrate


@pytest.fixture
def home(tmp_path) -> Path:
    home = tmp_path / "home"
    (home / "Library" / "Application Support").mkdir(parents=True)
    return home


def old_install(home: Path, episode_folder: str | None = None) -> Path:
    """What Pod_Convo left: its settings folder (with a model) and an Episode in its Episode folder."""
    old = home / "Library" / "Application Support" / "Pod_Convo"
    (old / "models").mkdir(parents=True)
    (old / "models" / "weights.bin").write_bytes(b"gigabytes")
    settings = {"look": "dark"} | ({"episode_folder": episode_folder} if episode_folder else {})
    (old / "settings.json").write_text(json.dumps(settings))
    episode = home / "Pod_Convo" / "Some Show" / "2026-11-17 Some Episode"
    episode.mkdir(parents=True)
    (episode / "episode.json").write_text("{}")
    return old


def saved(settings_dir: Path) -> dict:
    return json.loads((settings_dir / "settings.json").read_text())


def test_the_default_places_move_to_mulls(home):
    old_install(home)
    settings_dir = migrate.move_old_data(home)
    assert settings_dir == home / "Library" / "Application Support" / "Mull"
    assert (settings_dir / "models" / "weights.bin").read_bytes() == b"gigabytes"
    assert not (home / "Library" / "Application Support" / "Pod_Convo").exists()
    assert (home / "Mull" / "Some Show" / "2026-11-17 Some Episode" / "episode.json").exists()
    assert not (home / "Pod_Convo").exists()
    assert saved(settings_dir) == {"look": "dark", "episode_folder": str(home / "Mull")}


def test_settings_naming_the_old_default_folder_also_move(home):
    old_install(home, episode_folder="~/Pod_Convo")
    settings_dir = migrate.move_old_data(home)
    assert (home / "Mull" / "Some Show").is_dir()
    assert saved(settings_dir)["episode_folder"] == str(home / "Mull")


def test_a_custom_episode_folder_stays_where_it_is(home):
    custom = home / "Podcasts"
    custom.mkdir()
    old_install(home, episode_folder=str(custom))
    settings_dir = migrate.move_old_data(home)
    assert saved(settings_dir)["episode_folder"] == str(custom)
    assert custom.is_dir()
    assert (home / "Pod_Convo" / "Some Show").is_dir()  # not the Episode folder in use: left alone
    assert not (home / "Mull").exists()


def test_a_second_start_does_nothing(home):
    old_install(home)
    first = migrate.move_old_data(home)
    before = sorted(str(p) for p in home.rglob("*"))
    assert migrate.move_old_data(home) == first
    assert sorted(str(p) for p in home.rglob("*")) == before


def test_a_new_install_has_nothing_to_move(home):
    settings_dir = migrate.move_old_data(home)
    assert settings_dir == home / "Library" / "Application Support" / "Mull"
    assert not (home / "Mull").exists() and not settings_dir.exists()


@pytest.fixture
def locked(home):
    """Makes a folder unwritable (so nothing in it can be renamed) and gives it back afterwards."""
    folders = []

    def lock(folder: Path) -> None:
        folder.chmod(0o555)
        folders.append(folder)

    yield lock
    for folder in folders:
        folder.chmod(0o755)


def test_a_failed_settings_move_keeps_using_the_old_folder_and_says_so(home, locked):
    old = old_install(home)
    locked(home / "Library" / "Application Support")
    settings_dir = migrate.move_old_data(home)
    assert settings_dir == old
    assert (old / "models" / "weights.bin").exists()
    assert "Pod_Convo" in saved(old)["move_problem"]


def test_a_failed_episode_folder_move_keeps_using_the_old_folder_and_says_so(home, locked):
    old_install(home)
    locked(home)
    settings_dir = migrate.move_old_data(home)
    assert settings_dir == home / "Library" / "Application Support" / "Mull"  # this one moved
    assert (home / "Pod_Convo" / "Some Show").is_dir()
    assert not (home / "Mull").exists()
    assert saved(settings_dir)["episode_folder"] == str(home / "Pod_Convo")
    assert "from ~/Pod_Convo to ~/Mull" in saved(settings_dir)["move_problem"]


def test_a_later_start_that_can_move_clears_the_problem(home, locked):
    old_install(home)
    locked(home)
    migrate.move_old_data(home)
    (home).chmod(0o755)
    settings_dir = migrate.move_old_data(home)
    assert (home / "Mull" / "Some Show").is_dir()
    assert saved(settings_dir)["episode_folder"] == str(home / "Mull")
    assert "move_problem" not in saved(settings_dir)


def test_nothing_moves_while_pod_convo_is_still_running(home):
    from mull.instance import Instance

    old = old_install(home)
    still_running = Instance(old)
    assert still_running.claim()
    still_running.announce(47474)
    try:
        assert migrate.move_old_data(home) == old  # so `mull` finds it running, and the launcher shows its window
        assert (home / "Pod_Convo" / "Some Show").is_dir() and not (home / "Mull").exists()
    finally:
        still_running.release()
    assert migrate.move_old_data(home) == home / "Library" / "Application Support" / "Mull"
    assert (home / "Mull" / "Some Show").is_dir()
