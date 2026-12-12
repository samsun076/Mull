"""Mull used to be called Pod_Convo. On start, its folders move to Mull's once: renamed in place (the settings
folder holds GBs of models), never copied, never deleted. A move that fails leaves both where they are, the old
place stays in use, and `move_problem` in settings.json says so (Settings shows it) until a later start manages it.
"""

import json
from pathlib import Path

from mull import settings
from mull.instance import Instance

OLD_NAME = "Pod_Convo"
NEW_NAME = "Mull"


def move_old_data(home: Path) -> Path:
    """Move Pod_Convo's settings folder and (if it is still the default one) its Episode folder. Returns the
    settings folder to use."""
    support = home / "Library" / "Application Support"

    def short(path: Path) -> str:  # as people write it: ~/Mull
        return f"~/{path.relative_to(home)}"

    settings_dir, problems = support / NEW_NAME, []
    old_settings = support / OLD_NAME
    if Instance(old_settings).running():
        return old_settings  # Pod_Convo is still running: leave its folders alone until it has stopped
    if old_settings.is_dir() and not settings_dir.exists():
        try:
            old_settings.rename(settings_dir)
        except OSError as error:
            settings_dir = old_settings
            problems.append(f"Mull couldn't move its settings folder {short(old_settings)} to {short(support / NEW_NAME)} "
                            f"({error.strerror or error}), so it is still using the old one.")
    saved = settings.read(settings_dir)

    old_folder, new_folder = home / OLD_NAME, home / NEW_NAME
    folder = saved.get("episode_folder")
    if folder is None or _expand(folder, home) == old_folder:
        if old_folder.is_dir():
            if new_folder.exists():
                problems.append(f"Mull didn't move your Videos from {short(old_folder)} to {short(new_folder)}, as "
                                f"{short(new_folder)} already exists, so it is still using {short(old_folder)}.")
                folder = str(old_folder)
            else:
                try:
                    old_folder.rename(new_folder)
                    folder = str(new_folder)
                except OSError as error:
                    problems.append(f"Mull couldn't move your Videos from {short(old_folder)} to {short(new_folder)} "
                                    f"({error.strerror or error}), so it is still using {short(old_folder)}.")
                    folder = str(old_folder)
        elif folder is not None:
            folder = str(new_folder)  # the old default, gone: Mull's default from now on

    changed = {key: value for key, value in (("episode_folder", folder),) if value is not None}
    if changed or problems or "move_problem" in saved:
        _write(settings_dir, saved, changed, " ".join(problems))
    return settings_dir


def _expand(folder: str, home: Path) -> Path:
    return home / folder[2:] if folder.startswith("~/") else Path(folder)


def _write(settings_dir: Path, saved: dict, changed: dict, problem: str) -> None:
    new = {key: value for key, value in saved.items() if key != "move_problem"} | changed
    if problem:
        new["move_problem"] = problem
    if new != saved:
        settings_dir.mkdir(parents=True, exist_ok=True)
        temp = settings_dir / ".settings.json.tmp"
        temp.write_text(json.dumps(new, indent=2))
        temp.replace(settings_dir / "settings.json")
