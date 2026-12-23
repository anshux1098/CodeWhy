"""Optional closed/rejected PR miner via local `gh` CLI (zero extra Python deps).

Git history alone NEVER sees pull requests that were opened, debated, and closed
without merging. When `gh` is installed and authenticated, this module mines
recent closed-unmerged PRs so `check_if_tried` and `check_before_edit` can warn
about approaches the team already rejected.

Degrades silently to `[]` when `gh` is absent, unauthenticated, or offline.
"""
from __future__ import annotations

import json
from pathlib import Path
import shutil
import subprocess
from typing import Any

from app.local.pins import normalize_rel_path


def is_gh_available() -> bool:
    return shutil.which("gh") is not None


def fetch_closed_unmerged_prs(
    repo_root: Path,
    limit: int = 30,
    timeout_s: int = 20,
) -> list[dict[str, Any]]:
    """Fetch recent closed (non-merged) PRs using the user's local `gh` CLI."""
    if not is_gh_available():
        return []

    cmd = [
        "gh",
        "pr",
        "list",
        "--state",
        "closed",
        "--limit",
        str(limit),
        "--json",
        "number,title,author,closedAt,mergedAt,url,body,files,comments",
    ]
    try:
        proc = subprocess.run(
            cmd,
            cwd=str(repo_root),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout_s,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired):
        return []

    if proc.returncode != 0 or not proc.stdout:
        return []

    try:
        raw_prs = json.loads(proc.stdout)
    except ValueError:
        return []

    if not isinstance(raw_prs, list):
        return []

    closed_unmerged: list[dict[str, Any]] = []
    for pr in raw_prs:
        if not isinstance(pr, dict):
            continue
        # Only keep PRs that were CLOSED WITHOUT MERGING (rejected / abandoned attempts)
        if pr.get("mergedAt"):
            continue
        author_obj = pr.get("author") or {}
        author = author_obj.get("login", "") if isinstance(author_obj, dict) else str(author_obj)
        files_list = [
            normalize_rel_path(f.get("path", ""))
            for f in (pr.get("files") or [])
            if isinstance(f, dict) and f.get("path")
        ]
        # Prefer the last non-empty comment (often explains why it was closed) else first body line
        closing_quote = ""
        comments = pr.get("comments") or []
        if isinstance(comments, list):
            for c in reversed(comments):
                if isinstance(c, dict) and str(c.get("body") or "").strip():
                    first_line = next(
                        (ln.strip() for ln in str(c["body"]).splitlines() if ln.strip()),
                        "",
                    )
                    if first_line:
                        closing_quote = first_line[:240]
                        break
        if not closing_quote:
            body_text = str(pr.get("body") or "")
            closing_quote = next(
                (ln.strip()[:240] for ln in body_text.splitlines() if ln.strip()),
                str(pr.get("title") or "")[:240],
            )

        closed_unmerged.append({
            "number": int(pr.get("number") or 0),
            "title": str(pr.get("title") or "").strip()[:200],
            "author": author,
            "closed_at": str(pr.get("closedAt") or ""),
            "url": str(pr.get("url") or ""),
            "quote": closing_quote,
            "files": files_list[:25],
        })

    return closed_unmerged
