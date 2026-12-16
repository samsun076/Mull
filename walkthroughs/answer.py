"""Replay the recorded Claude response verbatim. Mull verifies the links again and handles Keep."""
import json
import sys
import time
from pathlib import Path

take = json.loads(Path(__file__).with_name("reply.json").read_text())
expected = take["question"]
answer, rest = take["text"].split("\n\n", 1)
cut = answer.index(" ", len(answer) // 3)
parts = [answer[:cut], answer[cut:], "\n\n" + rest]


def emit(**message):
    print(json.dumps(message), flush=True)


for raw in sys.stdin:
    request = json.loads(raw)
    if request["type"] == "control_request":
        emit(type="control_response", response={"request_id": request["request_id"], "response": {"account": {}}})
    elif request["type"] == "user":
        assert expected in raw, "Only replay the matching question"
        time.sleep(1)
        for i, part in enumerate(parts):
            emit(type="stream_event", event={"delta": {"type": "text_delta", "text": part}})
            time.sleep(1.2 if i < 2 else 0.12)
        emit(type="result", is_error=False, session_id="offline")
