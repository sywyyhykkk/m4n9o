"""RIDT tourism reviews. The public dashboard only shows the seeded rows."""
import hashlib
import hmac
import os
import random
import re
import secrets
import sqlite3
import time
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path

from textblob.en import polarity

DATABASE = Path(os.environ.get("STATE_DIRECTORY", ".data")) / "ridt.sqlite3"
HEATMAP_HOTELS = (
    "Hotel Flora", "Villa Tuscolana Park Hotel", "Hotel Castel Gandolfo",
    "Villa Mercede", "Excel Hotel Roma Ciampino", "Tenuta Cusmano", "Park Hotel Villa Grazioli",
)
HOTELS = HEATMAP_HOTELS + (
    "Agriturismo Le Grotte", "Locanda Specchio di Diana Albergo Diffuso", "Hotel Nespolo D'Oro",
    "Il Giardino di Diana Bed and Breakfast", "B&B Vistalago", "Hotel Colonna",
)
DAY = 86400


class Problem(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def rating(text):
    p = polarity(text)
    return 10 if p <= -.7 else 20 if p <= 0 else 30 if p <= .4 else 40 if p <= .7 else 50


def examples(today):
    # Reproducible fictional reviews for the original seven heatmap hotels.
    openings = (
        "We had a lovely room overlooking the garden.", "Beautiful views of the lake.",
        "Excellent breakfast on the terrace.", "The staff were wonderful.",
        "Perfect location for a weekend in the hills.", "The garden was gorgeous.",
        "We loved the breakfast and the friendly staff.", "The room was spotless.",
        "The room was quiet at night.", "A small balcony faced the garden.",
        "The staff arranged a taxi for us.", "Our room was close to the lift.",
        "The breakfast was disappointing.", "Awful noise from the street.",
        "The room smelled terrible.", "Service was slow at breakfast.",
    )
    endings = (
        "The staff gave us excellent directions.", "A wonderful stay.",
        "We loved the view at sunset.", "The bed was very comfortable.",
        "The terrace was beautiful.", "The coffee was great.", "We will return.",
        "The train station is a short walk away.", "We stayed for two nights.",
        "Parking was across the road.", "We had to wait for towels.",
        "The bathroom was too small.", "The coffee was terrible.",
    )
    details = (
        "We checked in after dinner.", "We visited with friends.", "We booked a double room.",
        "We arrived by train.", "We took a day trip to Rome.", "We came for a wedding.",
        "We stayed over the weekend.", "We booked two rooms.", "We were on our honeymoon.",
    )
    rng = random.Random(2019)
    seen = set()
    reviews = []
    for day in range(364, -1, -1):
        when = today - timedelta(days=day)
        volume = (12, 18, 27, 24, 36, 43, 37, 58, 48, 35, 21, 29)[when.month - 1]
        for _ in range(volume // 30 + int(rng.random() < volume % 30 / 30)):
            hotel = rng.choices(HEATMAP_HOTELS, weights=(24, 19, 16, 15, 11, 9, 6))[0]
            while True:
                content = " ".join((rng.choice(details), rng.choice(openings), rng.choice(endings)))
                if content not in seen:
                    seen.add(content)
                    break
            reviews.append(dict(date=when.isoformat(), hotel=hotel, content=content, rating=rating(content)))
    return reviews


def gallery_examples(today):
    """Additional fictional stays for the gallery and the 17 annual chart columns."""
    rng = random.Random(20261221)
    arrival = (
        "We stopped here on our way back from Rome.", "I spent a weekend here with my sister.",
        "We arrived just before midnight.", "My partner and I stayed for three nights.",
        "We booked at the last minute.", "Our family needed a room near the airport.",
        "I was here for a conference.", "We came down from Florence by train.",
        "We spent our anniversary here.", "This was our second visit to the area.",
        "I stayed here on a walking holiday.", "We checked in on a rainy Friday afternoon.",
        "We had a few days between flights.", "We drove up from the coast for one night.",
        "We picked this place for a cycling trip.", "I travelled alone and booked a single room.",
    )
    room = (
        "The room was comfortable and the shutters kept the early sun out.",
        "Our balcony was small but the view was fantastic.",
        "The bathroom was spotless and the shower had great water pressure.",
        "The bed was excellent. I slept through the night.",
        "I loved the old furniture and the high ceilings.",
        "We could hear every conversation in the hallway.",
        "The air conditioning was noisy and the room was too hot.",
        "The view over the rooftops was beautiful, especially at sunrise.",
        "The room was clean but there was nowhere to put a suitcase.",
        "The mattress was terrible and the pillows were flat.",
        "The room faced the courtyard so it was surprisingly quiet.",
        "A broken blind let in light from the car park all night.",
        "The room was ready early and the extra blankets were a nice touch.",
        "There was a lovely reading chair by the window.",
        "The bathroom was tiny and smelled awful.",
        "The Wi-Fi worked well even on the top floor.",
    )
    service = (
        "Breakfast was excellent, with fresh fruit and warm bread.",
        "The staff were friendly and marked a good walking route on our map.",
        "The receptionist recommended a wonderful little restaurant around the corner.",
        "The staff packed us a delicious breakfast for the early train.",
        "The coffee was disappointing and the eggs were cold.",
        "The staff were fantastic when we needed help with a missed connection.",
        "We waited nearly an hour for our keys and nobody told us why.",
        "Service at dinner was slow, but the pasta was great.",
        "It was an easy walk to the bus stop.", "We had trouble finding parking after dinner.",
        "The best part of the stay was having coffee outside each morning.",
        "The walk uphill with luggage was harder than we expected.",
        "The front desk kept our bags after checkout.", "Terrible service at reception.",
        "The homemade cakes at breakfast were perfect.", "I would happily come back.",
        "The restaurant was closed during our stay.", "The garden was a great place to read.",
        "We missed breakfast because the opening hours had changed.",
        "A very good base for exploring the towns around the lake.",
    )
    tips = (
        "If you have an early flight, ask the front desk to reserve a taxi the night before.",
        "Leave some time for a walk down to the lake before heading back to the city.",
        "There is a bakery across the square that opens before the first bus leaves.",
        "Bring comfortable shoes as the streets around the hotel are steep and uneven.",
        "Next time I would book directly and ask for a room away from the stairs.",
    )
    # Draw combinations without replacement. Cover every year for the original heatmap.
    combinations = rng.sample([(a, b, c) for a in arrival for b in room for c in service], 1000)
    first = today.replace(year=today.year - 16, month=1, day=1)
    for i, parts in enumerate(combinations):
        if i < 17 * len(HEATMAP_HOTELS):
            hotel = HEATMAP_HOTELS[i % len(HEATMAP_HOTELS)]
            year = first.year + i // len(HEATMAP_HOTELS)
            start = first.replace(year=year)
            end = min(today + timedelta(days=1), first.replace(year=year + 1))
            when = start + timedelta(days=rng.randrange((end - start).days))
        else:
            hotel = rng.choices(HOTELS, weights=(9, 8, 11, 13, 12, 15, 17, 3, 4, 5, 6, 7, 8))[0]
            when = first + timedelta(days=rng.randrange((today - first).days + 1))
        content = " ".join(parts)
        if rng.random() < .35:
            content += " " + rng.choice(tips)
        yield dict(date=when.isoformat(), hotel=hotel, content=content, rating=rating(content))


def password_hash(password, salt=None):
    if not isinstance(password, str) or not 10 <= len(password) <= 128:
        raise Problem(400, "Use 10 to 128 characters for the password.")
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 600000)
    return salt + ":" + digest.hex()


def verify(password, stored):
    actual = password_hash(password, stored.split(":")[0])
    if not hmac.compare_digest(actual, stored):
        raise Problem(401, "Check your username and password.")


def username(value):
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9_-]{3,32}", value):
        raise Problem(400, "Use 3–32 letters, digits, underscores or hyphens.")
    return value


def initialize():
    DATABASE.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(DATABASE)) as db, db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS accounts(
                id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE COLLATE NOCASE,
                password TEXT NOT NULL, status TEXT NOT NULL, expires INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE IF NOT EXISTS sessions(
                digest TEXT PRIMARY KEY, account INTEGER UNIQUE REFERENCES accounts(id) ON DELETE CASCADE,
                expires INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS reviews(
                id INTEGER PRIMARY KEY, hotel TEXT, date TEXT, rating INTEGER, content TEXT,
                sample INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE IF NOT EXISTS migrations(version INTEGER PRIMARY KEY);
            CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, time INTEGER, actor TEXT, event TEXT);
        """)
        db.execute("BEGIN IMMEDIATE")
        if db.execute("INSERT OR IGNORE INTO migrations VALUES (1)").rowcount:
            db.executemany("INSERT INTO reviews(hotel,date,rating,content,sample) "
                           "VALUES (:hotel,:date,:rating,:content,1)",
                           examples(datetime.now(timezone.utc).date()))
        if db.execute("INSERT OR IGNORE INTO migrations VALUES (2)").rowcount:
            db.executemany("INSERT INTO reviews(hotel,date,rating,content,sample) "
                           "VALUES (:hotel,:date,:rating,:content,1)",
                           gallery_examples(datetime.now(timezone.utc).date()))
        seed = Path(__file__).with_name("ridt-admin.hash")
        initial = os.getenv("RIDT_ADMIN_HASH") or (seed.read_text().strip() if seed.exists() else "")
        if initial:
            if not re.fullmatch("[0-9a-f]{32}:[0-9a-f]{64}", initial):
                raise ValueError("Invalid RIDT administrator verifier")
            db.execute("INSERT OR IGNORE INTO accounts(name,password,status) VALUES ('admin',?,'admin')", (initial,))


def identity(db, digest, now):
    row = db.execute("""SELECT a.id,name,status,a.expires FROM accounts a
        JOIN sessions s ON a.id=s.account WHERE digest=? AND s.expires>?""", (digest, now)).fetchone()
    return dict(row) if row else None


def active(user, now):
    return user and (user["status"] == "admin" or (user["status"] == "approved" and user["expires"] > now))


def view(db, user, now):
    member = bool(active(user, now))
    reviews = [dict(r) for r in db.execute(
        "SELECT hotel,date,rating,content,sample FROM reviews WHERE sample=1 OR ? ORDER BY date DESC,id DESC",
        (member,))]
    result = dict(user=user, hotels=HOTELS, member=member, reviews=reviews)
    if user and user["status"] == "admin":
        result["accounts"] = [dict(r) for r in db.execute(
            "SELECT id,name,status,expires FROM accounts WHERE status!='admin' ORDER BY id DESC")]
        result["logs"] = [dict(r) for r in db.execute(
            "SELECT id,time,actor,event FROM audit ORDER BY id DESC LIMIT 200")]
    return result


def manage(db, data, action, now):
    status = data.get("status")
    if action in ("add", "edit", "decide") and status not in ("approved", "pending", "rejected"):
        raise Problem(400, "Choose an account status.")
    days = data.get("days", 7)
    if type(days) is not int or not 1 <= days <= 365:
        raise Problem(400, "Choose 1–365 days.")
    expires = now + days * DAY if status == "approved" else 0
    if action == "decide":
        ids = data.get("ids")
        if (not isinstance(ids, list) or not 1 <= len(ids) <= 1000
                or any(type(i) is not int for i in ids) or status == "pending"):
            raise Problem(400, "Select pending accounts.")
        for account_id in ids:
            if not db.execute("UPDATE accounts SET status=?, expires=? WHERE id=? AND status='pending'",
                              (status, expires, account_id)).rowcount:
                raise Problem(409, "The waiting list changed. Refresh and try again.")
        return f"{status} accounts " + ", ".join(map(str, ids))
    if action == "add":
        name = username(data.get("name"))
        create(db, name, data.get("password"), status, expires)
        return f"added {name} ({status})"
    target = data.get("id")
    if type(target) is not int:
        raise Problem(400, "Select an account.")
    account = db.execute("SELECT * FROM accounts WHERE id=? AND status!='admin'", (target,)).fetchone()
    if not account:
        raise Problem(404, "Account unavailable.")
    name = account["name"]
    if action == "remove":
        db.execute("DELETE FROM accounts WHERE id=?", (target,))
        return f"deleted {name}"
    if action == "renew" and account["status"] == "approved":
        db.execute("UPDATE accounts SET expires=max(expires,?)+? WHERE id=?", (now, days * DAY, target))
        return f"extended {name} by {days} days"
    if action == "edit":
        new = username(data.get("name"))
        if status == account["status"]:
            expires = account["expires"]
        db.execute("UPDATE accounts SET name=?, status=?, expires=? WHERE id=?", (new, status, expires, target))
        db.execute("DELETE FROM sessions WHERE account=?", (target,))
        return f"edited {name} → {new} ({status})"
    raise Problem(400, "Invalid account action.")


def create(db, name, password, status, expires):
    if db.execute("SELECT count(*) FROM accounts WHERE status!='admin'").fetchone()[0] >= 1000:
        raise Problem(409, "Registration is full.")
    if name.lower() == "admin":
        raise Problem(409, "Username unavailable.")
    db.execute("INSERT INTO accounts(name,password,status,expires) VALUES (?,?,?,?)",
               (name, password_hash(password), status, expires))


def handle(data, token):
    now = int(time.time())
    action = data.get("action")
    digest = hashlib.sha256(token.encode()).hexdigest()
    with closing(sqlite3.connect(DATABASE)) as db, db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("BEGIN" if action == "view" else "BEGIN IMMEDIATE")
        user = identity(db, digest, now)
        if action == "view":
            return view(db, user, now)
        actor = user["name"] if user else ""
        event = action
        result = {}
        if action in ("login", "register"):
            actor = username(data.get("name"))
            if action == "register":
                create(db, actor, data.get("password"), "pending", 0)
            account = db.execute("SELECT * FROM accounts WHERE name=?", (actor,)).fetchone()
            if action == "login":
                verify(data.get("password"), account["password"] if account else "0" * 32 + ":" + "0" * 64)
            token = secrets.token_urlsafe(32)
            db.execute("DELETE FROM sessions WHERE digest=? OR expires<=?", (digest, now))
            db.execute("INSERT OR REPLACE INTO sessions VALUES (?,?,?)",
                       (hashlib.sha256(token.encode()).hexdigest(), account["id"], now + DAY))
            result["session"] = token
        elif action == "logout":
            db.execute("DELETE FROM sessions WHERE digest=?", (digest,))
            return {"session": ""}
        elif action == "review":
            text = data.get("content")
            hotel = data.get("hotel")
            if hotel not in HOTELS or not isinstance(text, str) or not 1 <= len(text.strip()) <= 200:
                raise Problem(400, "Choose a hotel and enter a review of up to 200 characters.")
            item = dict(hotel=hotel, date=datetime.now(timezone.utc).date().isoformat(),
                        content=text.strip(), rating=rating(text.strip()))
            if data.get("preview") is True:
                return {"preview": item}
            if not active(user, now):
                raise Problem(403, "An active trial is required to save reviews.")
            if db.execute("SELECT count(*) FROM reviews WHERE sample=0").fetchone()[0] >= 5000:
                raise Problem(409, "The review collection is full.")
            db.execute("INSERT INTO reviews(hotel,date,content,rating) VALUES (:hotel,:date,:content,:rating)", item)
            event = f"reviewed {hotel}"
        elif not user:
            raise Problem(401, "Please sign in again.")
        elif action == "profile":
            stored = db.execute("SELECT password FROM accounts WHERE id=?", (user["id"],)).fetchone()[0]
            verify(data.get("current"), stored)
            name = username(data.get("name"))
            if (name.lower() == "admin") != (user["status"] == "admin"):
                raise Problem(400, "The administrator name is reserved.")
            password = password_hash(data["password"]) if data.get("password") else stored
            db.execute("UPDATE accounts SET name=?,password=? WHERE id=?", (name, password, user["id"]))
            event = f"updated profile ({name})"
        elif user["status"] == "admin":
            event = manage(db, data, action, now)
        else:
            raise Problem(403, "Administrator access required.")
        db.execute("INSERT INTO audit(time,actor,event) VALUES (?,?,?)", (now, actor, event))
        db.execute("DELETE FROM audit WHERE id <= (SELECT max(id) FROM audit) - 10000")
        return result
