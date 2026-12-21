import os
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import ridt


class TestRIDT(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        ridt.DATABASE = Path(work.name) / "reviews.sqlite3"
        self.password = "temporary credential"
        with patch.dict(os.environ, RIDT_ADMIN_HASH=ridt.password_hash(self.password)):
            ridt.initialize()

    def call(self, action, token="", **values):
        return ridt.handle(dict(action=action, **values), token)

    def login(self, name="admin"):
        return self.call("login", name=name, password=self.password)["session"]

    def test_samples(self):
        rows = self.call("view")["reviews"]
        self.assertGreater(len(rows), 1300)
        self.assertTrue(all(r["sample"] for r in rows))
        self.assertEqual(set(r["hotel"] for r in rows), set(ridt.HOTELS))
        self.assertEqual(len({r["content"] for r in rows}), len(rows))
        ridt.initialize()
        self.assertEqual(self.call("view")["reviews"], rows)
        self.assertEqual([ridt.rating(s) for s in ("Terrible", "No opinion", "Excellent")], [10, 20, 50])
        with patch.object(ridt, "polarity", side_effect=[-.7, 0, .4, .7, 1]):
            self.assertEqual([ridt.rating("x") for _ in range(5)], [10, 20, 30, 40, 50])
        for bad in ("", " ", "a" * 201, None):
            with self.assertRaises(ridt.Problem):
                self.call("review", content=bad, hotel=ridt.HOTELS[0], preview=True)

    def test_gallery_upgrade(self):
        with sqlite3.connect(ridt.DATABASE) as db:
            # Reconstruct an existing installation with simulated and member data.
            db.execute("DELETE FROM reviews")
            db.execute("DELETE FROM migrations WHERE version=2")
            db.execute("INSERT INTO reviews VALUES (1,'Hotel Flora','2019-01-01',30,'Original',1)")
            db.execute("INSERT INTO reviews VALUES (2,'Hotel Flora','2026-01-01',40,'Member',0)")
            original = db.execute("SELECT * FROM reviews ORDER BY id").fetchall()
            db.commit()
            ridt.initialize()
            ridt.initialize()
            self.assertEqual(original, db.execute("SELECT * FROM reviews WHERE id<=2 ORDER BY id").fetchall())
            self.assertEqual(db.execute("SELECT count(*) FROM reviews WHERE sample=1").fetchone()[0], 1001)
            self.assertEqual(db.execute("SELECT count(DISTINCT hotel) FROM reviews").fetchone()[0], 13)

    def test_trial(self):
        admin = self.login()
        guest = self.call("register", name="Luca", password=self.password)["session"]
        review = dict(hotel=ridt.HOTELS[0], content="Excellent service!")
        self.assertEqual(self.call("review", preview=True, **review)["preview"]["rating"], 50)
        for token in ("", guest):
            self.assertNotIn("accounts", self.call("view", token))
            with self.assertRaises(ridt.Problem):
                self.call("review", token, **review)
            with self.assertRaises(ridt.Problem):
                self.call("decide", token, ids=[2], status="approved")
        member = self.call("view", admin)["accounts"][0]
        self.assertNotIn("password", member)
        sample = self.call("view", admin)["reviews"]
        with self.assertRaises(ridt.Problem):
            self.call("decide", admin, ids=[member["id"], -1], status="approved")
        self.call("decide", admin, ids=[member["id"]], status="approved")
        self.call("review", guest, **review)
        ridt.initialize()
        self.assertEqual(self.call("view", admin)["reviews"][0]["content"], review["content"])
        self.assertEqual(self.call("view", "")["reviews"], sample)
        with sqlite3.connect(ridt.DATABASE) as db:
            db.execute("UPDATE accounts SET expires=1 WHERE status='approved'")
        with self.assertRaises(ridt.Problem):
            self.call("review", guest, **review)
        self.call("renew", admin, id=member["id"], days=2)
        self.assertTrue(self.call("view", guest)["member"])
        self.call("remove", admin, id=member["id"])
        self.assertIsNone(self.call("view", guest)["user"])

    def test_accounts(self):
        with self.assertRaises(ridt.Problem):
            self.call("register", name="Admin", password=self.password)
        admin = self.login()
        self.call("add", admin, name="Rosa", password=self.password, status="pending")
        uid = self.call("view", admin)["accounts"][0]["id"]
        self.call("decide", admin, ids=[uid], status="rejected")
        self.assertFalse(self.call("view", self.login("Rosa"))["member"])
        self.call("edit", admin, id=uid, name="Anna", status="approved")
        token = self.login("Anna")
        self.call("profile", token, name="Emma", current=self.password, password="a new test password")
        with self.assertRaises(ridt.Problem):
            self.login("Emma")
        self.call("logout", token)
        self.assertIsNone(self.call("view", token)["user"])
        self.assertNotIn(self.password, str(self.call("view", admin)["logs"]))


if __name__ == "__main__":
    unittest.main()
