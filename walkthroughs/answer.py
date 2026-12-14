"""Scripted stream for the fictional Video. Mull still checks each link, renders the reply and saves Keep."""
import json
import sys
import time

parts = [
    "It’s an echo. ",
    "The whistle reflects ",
    "off the cliff and arrives late. [01:42:18]",
    "\n\nOn the ridge, ",
    "the two notes almost overlap. [01:44:36]",
    '\nMoments:\n[01:42:18] "One train, one whistle."\n[01:44:36] "Now listen from the ridge."',
]


def emit(**message):
    print(json.dumps(message), flush=True)


for raw in sys.stdin:
    request = json.loads(raw)
    if request["type"] == "control_request":
        emit(type="control_response", response={"request_id": request["request_id"], "response": {"account": {}}})
    elif request["type"] == "user":
        time.sleep(1)
        for i, part in enumerate(parts):
            emit(type="stream_event", event={"delta": {"type": "text_delta", "text": part}})
            time.sleep(1.2 if i in (0, 2, 4) else 0.12)
        emit(type="result", is_error=False, session_id="lantern")
