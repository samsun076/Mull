"""Record one real Mull Chat reply before editing. No command-line or account output is retained."""
import json
import os
from pathlib import Path

from mull import chats, claude, links, summary
from mull.library import Library
from seed import META

QUESTION = "How big is Orion? Does it have beds? One line each."


def ask():
    scratch = Path(os.environ["T"])
    target = scratch / "reply.json"
    if target.exists():
        raise FileExistsError(target)
    folder, episode = Library(scratch / "library").find(META["id"])
    transcript = json.loads((scratch / "transcript.json").read_text())
    instructions = chats.system_prompt(episode, transcript, summary.load(folder))
    ai = claude.Claude(claude.find, scratch / "settings" / "ai-room")
    helper = ai.helper("capsule", folder, instructions)
    try:
        reply = helper.ask(QUESTION, lambda text: None)
    finally:
        helper.close()
    if reply.error or reply.stopped or not reply.text:
        raise RuntimeError("Claude did not finish the answer")
    _, chips, moments = links.check(reply.text, transcript)
    target.write_text(json.dumps(dict(question=QUESTION, text=reply.text, chips=chips, moments=moments)))
    print("Checked time chips", [c["time"] for c in chips])


if __name__ == "__main__":
    ask()
