"""Exercise the SSH entry point in a temporary directory without systemd or a network."""
import io
import tarfile
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import release

DEPLOY = "deploy " + "a" * 40


def archive():
    data = io.BytesIO()
    with tarfile.open(fileobj=data, mode="w:gz") as tar:
        for name in [".output/server/index.mjs", ".output/public/index.html", "deploy/clipboard-service.py"]:
            tar.addfile(tarfile.TarInfo(name))
        marker = tarfile.TarInfo(".output/public/" + release.MARKER)
        marker.size = 40
        tar.addfile(marker, io.BytesIO(b"a" * 40))
    data.seek(0)
    return data


class ReleaseTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.initial = self.root / "releases" / "baseline"
        self.initial.mkdir(parents=True)
        self.current = self.root / "current"
        self.current.symlink_to(self.initial)
        root = patch.object(release, "ROOT", self.root)
        root.start()
        self.addCleanup(root.stop)

    @patch.object(release, "restart_and_check")
    def test_deploy_and_manual_rollback(self, check):
        release.run(DEPLOY, archive())
        active = self.current.resolve()
        self.assertNotEqual(active, self.initial)
        self.assertEqual((active / ".output/public" / release.MARKER).read_text(), "a" * 40)
        check.assert_called_once_with(active)
        release.run("rollback", None)
        self.assertEqual(self.current.resolve(), self.initial)
        self.assertEqual((self.root / "previous").resolve(), active)
        check.assert_called_with(self.initial)

    @patch.object(release, "restart_and_check")
    def test_health_failure_restores_working_release(self, check):
        release.run(DEPLOY, archive())
        working = self.current.resolve()
        check.side_effect = [RuntimeError("unhealthy"), None]
        with self.assertRaisesRegex(RuntimeError, "unhealthy"):
            release.run(DEPLOY, archive())
        self.assertEqual(self.current.resolve(), working)
        self.assertEqual((self.root / "previous").resolve(), self.initial)
        check.assert_called_with(working)

    def test_rejects_bad_commands_and_broken_archives(self):
        with self.assertRaises(ValueError):
            release.run("deploy bad", None)
        with self.assertRaisesRegex(ValueError, "does not match"):
            release.run("deploy " + "b" * 40, archive())
        with self.assertRaises(tarfile.ReadError):
            release.run(DEPLOY, io.BytesIO(b"invalid"))
        self.assertEqual(self.current.resolve(), self.initial)
        self.assertEqual(list(self.initial.parent.iterdir()), [self.initial])


if __name__ == "__main__":
    unittest.main()
