import importlib.util
import os
import sqlite3
import tempfile
import time
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
from unittest.mock import patch


spec = importlib.util.spec_from_file_location("scores", Path(__file__).with_name("clipboard-service.py"))
service = importlib.util.module_from_spec(spec)
with patch.dict(os.environ, CLIPBOARD_SERVICE_TOKEN="unit-test"):
    spec.loader.exec_module(service)


def entry(name="A", score=4):
    return name, score, str(uuid.uuid4()), int(time.time() * 1000) + 7200000


def submit(run):
    return service.crossing_scores(False, run)


class Scores(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        service.DATABASE = Path(work.name) / "crossing.sqlite3"
        with closing(sqlite3.connect(service.DATABASE)) as db:
            db.executescript("""
                CREATE TABLE scores (name TEXT PRIMARY KEY, score INTEGER NOT NULL);
                INSERT INTO scores VALUES ('Classic', 7);
                CREATE TABLE scores_v2 (name TEXT PRIMARY KEY, score INTEGER NOT NULL);
                INSERT INTO scores_v2 VALUES ('B', 4);
            """)
        service.initialize_scores()
        self.db = sqlite3.connect(service.DATABASE)
        self.addCleanup(self.db.close)

    def totals(self):
        return self.db.execute("SELECT names, receipts FROM crossing_totals").fetchone()

    def test_preserve_and_limit(self):
        with patch.object(service, "MAX_NAMES", 2):
            self.assertFalse(submit(entry("Z", 0))["record"])
            self.assertEqual([row["name"] for row in submit(entry())["entries"]], ["A", "B"])
            with self.assertRaises(service.BoardFull):
                submit(entry("C"))
            self.assertTrue(submit(entry("B", 8))["record"])
            self.assertFalse(submit(entry("B", 2))["record"])
            service.initialize_scores()
            self.assertEqual(self.totals(), (2, 4))
            self.assertEqual(service.crossing_scores(False)[0], {"name": "B", "score": 8})
            self.assertEqual(service.crossing_scores(True), [{"name": "Classic", "score": 7}])

    def test_concurrent_retries_are_read_only_after_first_save(self):
        run = entry()
        with ThreadPoolExecutor(max_workers=5) as pool:
            results = list(pool.map(submit, [run] * 5))
        self.assertTrue(all(result["record"] for result in results))
        self.assertEqual(self.totals(), (2, 1))
        with closing(sqlite3.connect(service.DATABASE)) as db:
            db.execute("PRAGMA query_only=ON")
            self.assertTrue(service.save_score(db, run))
            self.assertIsNone(service.save_score(db, ("A", 5, *run[2:])))

    def test_bounded_expiry_and_receipt_cap(self):
        current = entry()
        submit(current)
        for _ in range(2):
            submit((*entry()[:3], 1))
        with patch.object(service, "MAX_RECEIPTS", 3), patch.object(service, "CLEANUP_BATCH", 1):
            with self.assertRaises(sqlite3.OperationalError):
                submit(entry("C"))
            self.assertTrue(submit(current)["record"])
            service.clean_receipts()
            self.assertEqual(self.totals(), (2, 2))
            service.clean_receipts()
            self.assertEqual(self.totals(), (2, 1))
            self.assertTrue(submit(entry("C"))["record"])
            self.assertTrue(submit(current)["record"])
            self.assertEqual(self.totals(), (3, 2))

    def test_indexed_queries(self):
        for query, index in [
            ("SELECT name, score FROM scores_v2 ORDER BY score DESC, name LIMIT 10", "scores_v2_rank"),
            ("SELECT rowid FROM crossing_runs WHERE expires < 1 ORDER BY expires LIMIT 500", "crossing_expiry"),
        ]:
            plan = str(self.db.execute("EXPLAIN QUERY PLAN " + query).fetchall())
            self.assertIn(index, plan)
            self.assertNotIn("TEMP B-TREE", plan)


if __name__ == "__main__":
    unittest.main()
