#!/usr/bin/env python3
"""
Byte OS - Local PC Notification & Folder Bridge
100% private and offline-safe: communicates only with http://localhost:3000.
Uses only Python standard library modules (no extra pip packages required).
"""

import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

BYTE_NOTIFY_URL = os.environ.get(
    "BYTE_NOTIFY_URL", "http://localhost:3000/api/system/notify"
)
WATCH_DIR = Path(os.environ.get("BYTE_WATCH_DIR", str(Path.home() / "Desktop")))
POLL_INTERVAL_SECONDS = int(os.environ.get("BYTE_POLL_INTERVAL", "5"))


def send_notice(source: str, title: str, message: str, severity: str = "info") -> bool:
    payload = json.dumps(
        {
            "source": source,
            "title": title,
            "message": message,
            "severity": severity,
        }
    ).encode("utf-8")

    req = urllib.request.Request(
        BYTE_NOTIFY_URL,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=3) as resp:
            return 200 <= resp.status < 300
    except (urllib.error.URLError, TimeoutError) as exc:
        print(f"[byte-bridge] waiting for Byte server ({exc})", file=sys.stderr)
        return False


def snapshot_folder(folder: Path) -> set[str]:
    if not folder.exists():
        return set()
    try:
        return {entry.name for entry in folder.iterdir()}
    except PermissionError:
        return set()


def main() -> None:
    print(f"[byte-bridge] Watching folder: {WATCH_DIR}")
    print(f"[byte-bridge] Forwarding notices to: {BYTE_NOTIFY_URL}")

    send_notice(
        source="pc-watcher",
        title="Byte PC Bridge Connected",
        message=f"Monitoring {WATCH_DIR.name} locally.",
        severity="success",
    )

    known_entries = snapshot_folder(WATCH_DIR)

    while True:
        time.sleep(POLL_INTERVAL_SECONDS)
        current_entries = snapshot_folder(WATCH_DIR)

        added = current_entries - known_entries
        removed = known_entries - current_entries

        for name in sorted(added):
            send_notice(
                source="desktop-watcher",
                title="New Desktop Item",
                message=f"Detected '{name}' in {WATCH_DIR.name}.",
                severity="info",
            )

        for name in sorted(removed):
            send_notice(
                source="desktop-watcher",
                title="Desktop Item Removed",
                message=f"'{name}' was removed from {WATCH_DIR.name}.",
                severity="warning",
            )

        known_entries = current_entries


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n[byte-bridge] Stopped cleanly.")
