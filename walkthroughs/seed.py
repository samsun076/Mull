"""Run Mull's normal processing steps once, substituting only the local NASA source for a download."""
import os
import shutil
import threading
from pathlib import Path

from mull import claude, settings, speakers, speech
from mull.library import Library
from mull.line import Job
from mull.steps import AI, FindSpeakers, GuessNames, MakeTranscript, WriteSummary

META = dict(id="HWHAP000028", title="3 Weeks in a Capsule", channel="Houston We Have a Podcast",
            duration=3113, upload_date="20180119", language="en",
            webpage_url="https://www.nasa.gov/podcasts/houston-we-have-a-podcast/3-weeks-in-a-capsule/",
            description="Jessica Vos, Crew Systems Engineer, talks about how astronauts will operate in the Orion "
                        "capsule for deep-space missions that can go up to 3 weeks: like how they’ll eat, sleep, "
                        "exercise, work, and if needed, be prepared for the worst. HWHAP Episode 28.")


class LocalOnly:
    def run(self, job):
        raise FileNotFoundError("Missing NASA MP3")

    def online(self):
        return True


def process():
    scratch = Path(os.environ["T"])
    root, folder = scratch / "settings", scratch / "library"
    if not (root / "models").is_symlink():
        raise RuntimeError("Point the temporary models link at the preloaded cache first")
    settings.save(root, episode_folder=str(folder), setup_seen=True, models_ready=True, default_ai="claude")
    library = Library(folder)
    if not library.find(META["id"]):
        library.add(META, (scratch / "episode.jpg").read_bytes())
    video, episode = library.find(META["id"])
    if "speakers" not in episode["steps_done"]:
        (video / "nasa.mp3").unlink(missing_ok=True)
        os.link(scratch / "nasa.mp3", video / "nasa.mp3")
        episode["audio"] = "nasa.mp3"
        if not episode["steps_done"]:
            episode["steps_done"].append("audio")
    ai = AI({"claude": claude.Claude(claude.find, root / "ai-room")}, lambda: "claude")
    job = Job(video, episode, lambda n, note=None: print(note or round(n or 0), flush=True), threading.Event())
    for step in [
        MakeTranscript(lambda: speech.engines(root), LocalOnly()),
        FindSpeakers(lambda: speakers.engines(root), LocalOnly()),
        GuessNames(ai, lambda _: None),
        WriteSummary(ai, root, lambda _: []),  # No SponsorBlock lookup for a local recording.
    ]:
        if step.id in episode["steps_done"]:
            continue
        print(step.id, flush=True)
        step.run(job)
        step.after_done(job)
        episode["steps_done"].append(step.id)
        library.save(video, episode)
    for name in ("transcript.json", "summary.json"):
        shutil.copyfile(video / name, scratch / name)
    print(episode.get("models"), episode.get("timings"), flush=True)


if __name__ == "__main__":
    process()
