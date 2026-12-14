#!/usr/bin/python3
"""Forced SSH command for the unprivileged M4N9O release account."""
import fcntl
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
from pathlib import Path
from urllib.request import urlopen

ROOT = Path("/srv/m4n9o")
SITE = "https://m4n9o.com"
MARKER = "m4n9o-release.txt"


def unpack(sha, stream):
    releases = ROOT / "releases"
    release = Path(tempfile.mkdtemp(prefix=sha + "-", dir=releases))
    try:
        with tarfile.open(fileobj=stream, mode="r|gz") as archive:
            archive.extractall(release, filter="data")
        for name in [".output/server/index.mjs", "deploy/clipboard-service.py"]:
            if not (release / name).is_file():
                raise ValueError(f"Missing {name}")
        if (release / ".output/public" / MARKER).read_text().strip() != sha:
            raise ValueError("Release archive does not match the requested commit")
        release.chmod(0o755)
        return release
    except BaseException:
        shutil.rmtree(release)
        raise


def link(name, target):
    pending = ROOT / ("." + name + ".next")
    pending.unlink(missing_ok=True)
    pending.symlink_to(target)
    pending.replace(ROOT / name)


def healthy(release):
    # The original hand-installed release predates the build marker.
    if release.name != "baseline":
        with urlopen(f"{SITE}/{MARKER}?v={release.name}", timeout=5) as response:
            if response.read(256).decode().strip() != release.name.split("-")[0]:
                raise ValueError("The public site is serving another release")
    with urlopen(f"{SITE}/project/sunset-crossing?v={release.name}", timeout=5) as response:
        if b"Sunset Crossing" not in response.read(256000):
            raise ValueError("Missing game page")
    with urlopen(f"{SITE}/api/crossing/scores?v={release.name}", timeout=5) as response:
        if not isinstance(json.load(response), list):
            raise ValueError("Unexpected scoreboard response")


def restart_and_check(release):
    subprocess.run(["sudo", "-n", "/usr/bin/systemctl", "restart",
                    "m4n9o-clipboard.service", "m4n9o-web.service"], check=True, timeout=90)
    for attempt in range(10):
        try:
            healthy(release)
            return
        except (OSError, ValueError) as error:
            if attempt == 9:
                raise
            print(f"Waiting for {release.name}: {error}", flush=True)
            time.sleep(2)


def switch(current, target):
    link("current", target)
    try:
        restart_and_check(target)
        link("previous", current)
    except BaseException:
        print(f"Restoring {current.name}", flush=True)
        link("current", current)
        restart_and_check(current)
        raise
    print(f"Active release: {target.name}", flush=True)


def run(command, stream):
    match = re.fullmatch(r"deploy ([a-f0-9]{40})", command)
    if not match and command != "rollback":
        raise ValueError("Expected deploy <commit> or rollback")
    with (ROOT / ".release.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        current = (ROOT / "current").resolve(strict=True)
        if not (ROOT / "current").is_symlink() or current.parent != ROOT / "releases":
            raise ValueError("Set up the current release first")
        if match:
            target = unpack(match[1], stream)
        else:
            target = (ROOT / "previous").resolve(strict=True)
            if target.parent != ROOT / "releases" or target == current:
                raise ValueError("No previous release")
        switch(current, target)


if __name__ == "__main__":
    run(os.environ.get("SSH_ORIGINAL_COMMAND", ""), sys.stdin.buffer)
