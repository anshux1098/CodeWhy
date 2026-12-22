"""Core local-first guardrail engine — strict Zero-Noise, verbatim quotes only."""
from __future__ import annotations

from pathlib import Path
import re
import subprocess
from typing import Any, Sequence

from app.local.pins import load_pin_rules, match_pin_rules, normalize_rel_path
from app.local.scanner import (
    DEFAULT_MAX_COMMITS,
    find_repo_root,
    load_or_scan_index,
)

HOTSPOT_FIX_THRESHOLD = 4
_DIFF_FILE_RE = re.compile(r"^\+\+\+\s+b/(.+)$", re.MULTILINE)
_TOKEN_RE = re.compile(r"[a-zA-Z0-9_]{3,}")
_STOPWORDS = frozenset({
    "the", "and", "for", "with", "that", "this", "from", "have", "has", "was",
    "were", "are", "not", "but", "into", "about", "what", "why", "how", "can",
    "should", "would", "could", "already", "tried", "ever", "anyone", "before",
    "change", "changes", "add", "adding", "remove", "code", "file", "repo",
})


def extract_files_from_diff(diff_text: str) -> list[str]:
    """Extract normalized changed file paths from a unified git diff."""
    files: list[str] = []
    seen: set[str] = set()
    for m in _DIFF_FILE_RE.finditer(diff_text or ""):
        rel = normalize_rel_path(m.group(1))
        if rel and rel != "/dev/null" and rel not in seen:
            seen.add(rel)
            files.append(rel)
    return files


def get_staged_diff_and_files(repo_root: Path) -> tuple[list[str], str]:
    """Read staged file list and unified diff from `git diff --staged`."""
    root = find_repo_root(repo_root)
    names_proc = subprocess.run(
        ["git", "diff", "--staged", "--name-only"],
        cwd=str(root),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=10,
        check=False,
    )
    diff_proc = subprocess.run(
        ["git", "diff", "--staged", "--unified=1"],
        cwd=str(root),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=15,
        check=False,
    )
    files = [
        normalize_rel_path(line)
        for line in (names_proc.stdout or "").splitlines()
        if line.strip()
    ]
    return files, (diff_proc.stdout or "")


def _match_path(candidate: str, target: str) -> bool:
    c = normalize_rel_path(candidate)
    t = normalize_rel_path(target)
    return c == t or c.endswith(f"/{t}") or t.endswith(f"/{c}")


def check_before_edit(
    repo_root: Path,
    files: Sequence[str] = (),
    diff_text: str = "",
    max_commits: int = DEFAULT_MAX_COMMITS,
) -> dict[str, Any]:
    """Pre-edit scar-tissue guardrail check.

    Zero-Noise Guarantee:
      - Returns `verdict: "CLEAR"` with empty warnings when no pin rules,
        reverts, defensive scar comments, or high-churn fix hotspots apply.
      - Returns `WARN` for defensive scar comments, fix hotspots, or `warn` pins.
      - Returns `STOP` for past reverts touching the file or `stop` pins.
    """
    root = find_repo_root(repo_root)
    index = load_or_scan_index(root, max_commits=max_commits)
    pin_rules = load_pin_rules(root)

    target_files: list[str] = []
    seen: set[str] = set()
    for raw in [*files, *extract_files_from_diff(diff_text)]:
        rel = normalize_rel_path(raw)
        # If an absolute path inside repo_root was supplied (e.g. by an IDE hook), relativize it
        try:
            p = Path(raw)
            if p.is_absolute():
                rel = normalize_rel_path(p.resolve().relative_to(root).as_posix())
        except (OSError, ValueError):
            pass
        if rel and rel not in seen:
            seen.add(rel)
            target_files.append(rel)

    if not target_files:
        return {
            "repo": index["repo_name"],
            "verdict": "CLEAR",
            "files_checked": 0,
            "findings": [],
            "who_to_ask": [],
        }

    reverts = index.get("reverts") or []
    scars = index.get("defensive_comments") or []
    files_meta: dict[str, dict[str, Any]] = index.get("files") or {}

    findings: list[dict[str, Any]] = []
    owner_scores: dict[str, dict[str, Any]] = {}
    verdict_rank = {"CLEAR": 0, "WARN": 1, "STOP": 2}
    overall = "CLEAR"

    for f in target_files:
        matched_pins = match_pin_rules(pin_rules, f)
        matched_reverts = [
            rev for rev in reverts
            if any(_match_path(rf, f) for rf in (rev.get("files") or []))
        ]
        matched_scars = [s for s in scars if _match_path(s.get("file", ""), f)]

        meta_key = next((k for k in files_meta if _match_path(k, f)), None)
        fmeta = files_meta.get(meta_key, {}) if meta_key else {}
        fix_count = int(fmeta.get("fix_commits", 0))
        total_commits = int(fmeta.get("commits", 0))
        is_hotspot = fix_count >= HOTSPOT_FIX_THRESHOLD

        for o in fmeta.get("owners") or []:
            auth = o.get("author")
            if not auth:
                continue
            prev = owner_scores.get(auth)
            if prev is None:
                owner_scores[auth] = dict(o)
            else:
                prev["commits"] = int(prev.get("commits", 0)) + int(o.get("commits", 0))
                if str(o.get("last_active", "")) > str(prev.get("last_active", "")):
                    prev["last_active"] = o.get("last_active", "")

        file_verdict = "CLEAR"
        reasons: list[str] = []

        if any(p.severity == "stop" for p in matched_pins):
            file_verdict = "STOP"
        elif matched_reverts:
            file_verdict = "STOP"
        elif matched_pins or matched_scars or is_hotspot:
            file_verdict = "WARN"

        for p in matched_pins:
            reasons.append(f"[PIN:{p.id}] {p.reason}" + (f" (owner: {p.owner})" if p.owner else ""))
        for rev in matched_reverts[:3]:
            pr_part = f" (PR #{rev['pr_number']})" if rev.get("pr_number") else ""
            reasons.append(f"[REVERT {rev['sha']}{pr_part}] {rev['quote']}")
        for sc in matched_scars[:3]:
            reasons.append(f"[SCAR L{sc['line']}] {sc['quote']}")
        if is_hotspot:
            reasons.append(
                f"[HOTSPOT] {fix_count} bug-fix commits out of {total_commits} recent commits — touch carefully."
            )

        if verdict_rank[file_verdict] > verdict_rank[overall]:
            overall = file_verdict

        # Zero-Noise: only include files that actually have scar tissue / warnings / stops
        if file_verdict != "CLEAR":
            findings.append({
                "file": f,
                "verdict": file_verdict,
                "reasons": reasons,
                "pins": [p.to_dict() for p in matched_pins],
                "reverts": matched_reverts[:5],
                "defensive_comments": matched_scars[:5],
                "fix_commits": fix_count,
                "total_commits": total_commits,
            })

    who_to_ask = sorted(
        owner_scores.values(),
        key=lambda o: (int(o.get("commits", 0)), str(o.get("last_active", ""))),
        reverse=True,
    )[:3]

    return {
        "repo": index["repo_name"],
        "verdict": overall,
        "files_checked": len(target_files),
        "findings": findings,
        "who_to_ask": who_to_ask,
    }


def check_if_tried(
    repo_root: Path,
    query: str,
    max_commits: int = DEFAULT_MAX_COMMITS,
) -> dict[str, Any]:
    """Search reverts, pinned rules, defensive comments, and commit history for prior attempts."""
    root = find_repo_root(repo_root)
    index = load_or_scan_index(root, max_commits=max_commits)
    pin_rules = load_pin_rules(root)

    tokens = [
        t.lower()
        for t in _TOKEN_RE.findall(query or "")
        if t.lower() not in _STOPWORDS
    ]
    if not tokens:
        return {
            "repo": index["repo_name"],
            "query": query,
            "verdict": "NO_QUERY_TOKENS",
            "reverted_matches": [],
            "pinned_matches": [],
            "commit_matches": [],
            "comment_matches": [],
        }

    def _score(text: str) -> int:
        low = text.lower()
        return sum(1 for tok in set(tokens) if tok in low)

    reverted_matches: list[dict[str, Any]] = []
    for rev in index.get("reverts") or []:
        hay = f"{rev.get('subject', '')} {rev.get('quote', '')} {' '.join(rev.get('files') or [])}"
        sc = _score(hay)
        if sc > 0:
            reverted_matches.append({**rev, "_score": sc})
    reverted_matches.sort(key=lambda r: (r["_score"], r.get("date", "")), reverse=True)

    pinned_matches: list[dict[str, Any]] = []
    for p in pin_rules:
        hay = f"{p.id} {p.reason} {' '.join(p.paths)} {' '.join(p.keywords)}"
        sc = _score(hay)
        if sc > 0:
            pinned_matches.append({**p.to_dict(), "_score": sc})
    pinned_matches.sort(key=lambda r: r["_score"], reverse=True)

    commit_matches: list[dict[str, Any]] = []
    for c in index.get("commits") or []:
        if c.get("is_revert"):
            continue
        hay = f"{c.get('subject', '')} {' '.join(c.get('files') or [])}"
        sc = _score(hay)
        if sc > 0:
            commit_matches.append({**c, "_score": sc})
    commit_matches.sort(key=lambda r: (r["_score"], r.get("date", "")), reverse=True)

    comment_matches: list[dict[str, Any]] = []
    for s in index.get("defensive_comments") or []:
        hay = f"{s.get('file', '')} {s.get('quote', '')}"
        sc = _score(hay)
        if sc > 0:
            comment_matches.append({**s, "_score": sc})
    comment_matches.sort(key=lambda r: r["_score"], reverse=True)

    if reverted_matches:
        verdict = "PREVIOUSLY_REVERTED"
    elif pinned_matches:
        verdict = "GOVERNED_BY_PIN"
    elif commit_matches or comment_matches:
        verdict = "PRIOR_HISTORY_FOUND"
    else:
        verdict = "NO_PRIOR_RECORD"

    def _clean(items: list[dict[str, Any]], cap: int) -> list[dict[str, Any]]:
        return [{k: v for k, v in item.items() if k != "_score"} for item in items[:cap]]

    return {
        "repo": index["repo_name"],
        "query": query,
        "tokens": sorted(set(tokens)),
        "verdict": verdict,
        "reverted_matches": _clean(reverted_matches, 5),
        "pinned_matches": _clean(pinned_matches, 5),
        "commit_matches": _clean(commit_matches, 8),
        "comment_matches": _clean(comment_matches, 5),
    }


def line_why(
    repo_root: Path,
    file_path: str,
    start_line: int,
    end_line: int | None = None,
    max_commits: int = 5,
) -> dict[str, Any]:
    """Run targeted `git log -L` to explain why specific lines exist (verbatim quotes)."""
    root = find_repo_root(repo_root)
    rel = normalize_rel_path(file_path)
    try:
        candidate = (root / rel).resolve()
        if not candidate.is_relative_to(root):
            return {"error": "Path escapes repository root", "file": rel, "history": []}
        rel = candidate.relative_to(root).as_posix()
    except (OSError, ValueError):
        return {"error": "Invalid file path", "file": rel, "history": []}

    end = max(start_line, end_line or start_line)
    fmt = "---CW_COMMIT---\n%H\n%an\n%aI\n%s\n%b\n---CW_BODY_END---"
    proc = subprocess.run(
        ["git", "log", f"-n{max_commits}", "--no-patch", f"--format={fmt}", f"-L{start_line},{end}:{rel}"],
        cwd=str(root),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=15,
        check=False,
    )
    if proc.returncode != 0:
        return {
            "file": rel,
            "start_line": start_line,
            "end_line": end,
            "history": [],
            "note": (proc.stderr or "Unable to trace line history").strip()[:240],
        }

    history: list[dict[str, Any]] = []
    for block in (proc.stdout or "").split("---CW_COMMIT---\n"):
        if not block.strip() or "---CW_BODY_END---" not in block:
            continue
        meta_part = block.split("---CW_BODY_END---", 1)[0]
        lines = meta_part.splitlines()
        if len(lines) < 4:
            continue
        sha = lines[0].strip()
        author = lines[1].strip()
        date_iso = lines[2].strip()
        subject = lines[3].strip()
        body = "\n".join(lines[4:]).strip()
        history.append({
            "sha": sha[:10],
            "author": author,
            "date": date_iso,
            "subject": subject,
            "body": body[:400],
        })

    return {
        "file": rel,
        "start_line": start_line,
        "end_line": end,
        "history": history,
    }


def build_onboard_brief(
    repo_root: Path,
    max_commits: int = DEFAULT_MAX_COMMITS,
) -> dict[str, Any]:
    """Generate a 30-second grounded repo onboarding brief from local git history."""
    root = find_repo_root(repo_root)
    index = load_or_scan_index(root, max_commits=max_commits)
    pin_rules = load_pin_rules(root)

    files_meta: dict[str, dict[str, Any]] = index.get("files") or {}
    hotspots = sorted(
        (
            {
                "file": f,
                "fix_commits": int(m.get("fix_commits", 0)),
                "revert_commits": int(m.get("revert_commits", 0)),
                "total_commits": int(m.get("commits", 0)),
                "top_owner": (m.get("owners") or [{}])[0].get("author", ""),
            }
            for f, m in files_meta.items()
            if int(m.get("fix_commits", 0)) > 0 or int(m.get("revert_commits", 0)) > 0
        ),
        key=lambda x: (x["revert_commits"] * 3 + x["fix_commits"], x["total_commits"]),
        reverse=True,
    )[:8]

    return {
        "repo": index["repo_name"],
        "branch": index["branch"],
        "head_sha": index["head_sha"][:10],
        "commits_scanned": index["commits_scanned"],
        "tracked_files_count": index["tracked_files_count"],
        "top_directories": index.get("top_directories") or [],
        "top_extensions": index.get("top_extensions") or [],
        "top_maintainers": index.get("top_maintainers") or [],
        "pinned_rules_count": len(pin_rules),
        "pinned_rules": [p.to_dict() for p in pin_rules],
        "reverts_count": len(index.get("reverts") or []),
        "recent_reverts": (index.get("reverts") or [])[:5],
        "hotspot_files": hotspots,
        "defensive_comments_count": len(index.get("defensive_comments") or []),
    }
