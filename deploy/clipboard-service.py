#!/usr/bin/env python3
"""Shared clipboard and Sunset Crossing scoreboard for the M4N9O site."""

import hmac
import json
import os
import sqlite3
import threading
import time
import unicodedata
from contextlib import closing
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


TOKEN = os.environ["CLIPBOARD_SERVICE_TOKEN"]
PORT = int(os.environ.get("CLIPBOARD_SERVICE_PORT", "8765"))
LIFETIME_SECONDS = 600
MAX_TEXT_BYTES = 32768

lock = threading.Lock()
text = None
expires_at = 0.0
generation = 0
clear_timer = None


def clear_if_current(expected_generation):
    global text, expires_at
    with lock:
        if generation == expected_generation:
            text = None
            expires_at = 0.0


def current_value():
    global text, expires_at
    with lock:
        if text is not None and time.time() >= expires_at:
            text = None
            expires_at = 0.0
        expiry = (
            datetime.fromtimestamp(expires_at, timezone.utc).isoformat()
            if text is not None
            else None
        )
        return {"text": text, "expiresAt": expiry}


def crossing_scores(legacy, entry=None):
    directory = Path(os.environ.get("STATE_DIRECTORY", ".data"))
    directory.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(directory / "crossing.sqlite3")) as db, db:
        table = "scores" if legacy else "scores_v2"
        db.execute(f"CREATE TABLE IF NOT EXISTS {table} (name TEXT PRIMARY KEY, score INTEGER NOT NULL)")
        if entry is not None:
            name, score, run_id, expires = entry
            db.execute("BEGIN IMMEDIATE")
            db.execute("CREATE TABLE IF NOT EXISTS crossing_runs "
                       "(id TEXT PRIMARY KEY, score INTEGER, record INTEGER, expires INTEGER)")
            db.execute("DELETE FROM crossing_runs WHERE expires < ?", (int(time.time() * 1000) - 60000,))
            receipt = db.execute("SELECT score, record FROM crossing_runs WHERE id = ?", (run_id,)).fetchone()
            if receipt:
                if receipt[0] != score:
                    return None
                record = bool(receipt[1])
            else:
                changed = db.execute(
                    "INSERT INTO scores_v2 VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET "
                    "score = excluded.score WHERE excluded.score > scores_v2.score", (name, score)
                )
                record = changed.rowcount == 1 and score > 0
                db.execute("INSERT INTO crossing_runs VALUES (?, ?, ?, ?)", (run_id, score, record, expires))
        entries = [{"name": name, "score": score} for name, score in db.execute(
            f"SELECT name, score FROM {table} ORDER BY score DESC, name LIMIT 10"
        )]
        return entries if entry is None else {"entries": entries, "record": record}


class ClipboardHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def respond(self, status, payload):
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def authorized(self):
        supplied = self.headers.get("X-Clipboard-Token", "")
        if hmac.compare_digest(supplied, TOKEN):
            return True
        self.respond(401, {"error": "Unauthorized"})
        return False

    def do_GET(self):
        if self.path in ("/crossing", "/crossing/v2"):
            if self.authorized():
                self.handle_crossing(write=False)
            return
        if self.path != "/clipboard":
            self.respond(404, {"error": "Not found"})
        elif self.authorized():
            self.respond(200, current_value())

    def handle_crossing(self, write):
        entry = None
        if write:
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= 1024:
                    raise ValueError()
                body = json.loads(self.rfile.read(length))
                name, score = body["name"], body["score"]
                if not isinstance(name, str):
                    raise ValueError()
                name = unicodedata.normalize("NFC", name.strip())
                if not 1 <= len(name) <= 20 or not name.isprintable():
                    raise ValueError()
                if type(score) is not int or not 0 <= score <= 1000000:
                    raise ValueError()
                run_id, expires = body["id"], body["expires"]
                if not isinstance(run_id, str) or len(run_id) != 36 or type(expires) is not int:
                    raise ValueError()
                entry = (name, score, run_id, expires)
            except (ValueError, KeyError, TypeError):
                self.respond(400, {"error": "Invalid name or score"})
                return
        try:
            result = crossing_scores(self.path == "/crossing", entry)
            if result is None:
                self.respond(409, {"error": "Run already submitted"})
            else:
                self.respond(200, result)
        except (OSError, sqlite3.Error):
            self.respond(503, {"error": "Scoreboard unavailable"})

    def do_POST(self):
        global text, expires_at, generation, clear_timer

        if self.path == "/crossing/v2":
            if self.authorized():
                self.handle_crossing(write=True)
            return

        if self.path != "/clipboard":
            self.respond(404, {"error": "Not found"})
            return
        if not self.authorized():
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 1 or length > MAX_TEXT_BYTES + 100:
                raise ValueError("Invalid length")
            body = json.loads(self.rfile.read(length))
            next_text = body["text"]
            if not isinstance(next_text, str) or not next_text or len(next_text.encode("utf-8")) > MAX_TEXT_BYTES:
                raise ValueError("Invalid text")
        except (ValueError, KeyError, TypeError, UnicodeDecodeError, json.JSONDecodeError):
            self.respond(400, {"error": "Invalid text"})
            return

        with lock:
            if clear_timer is not None:
                clear_timer.cancel()
            generation += 1
            text = next_text
            expires_at = time.time() + LIFETIME_SECONDS
            clear_timer = threading.Timer(LIFETIME_SECONDS, clear_if_current, args=(generation,))
            clear_timer.daemon = True
            clear_timer.start()

        self.respond(200, current_value())


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", PORT), ClipboardHandler).serve_forever()
