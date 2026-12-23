"""Zero-LLM local git scar-tissue scanner.

Mines ONLY high-signal engineering history directly from local `git`:
  1. Reverted commits (`Revert "..."` / `This reverts commit <sha>`) + touched files
  2. Bug-fix churn hotspots (files fixed repeatedly)
  3. Defensive scar-tissue comments (`DO NOT REMOVE`, `WORKAROUND`, `HACK:`, etc.)
  4. Real recent human owners per file (bots filtered out)

Persists a compact JSON index to `<repo>/.codewhy/index.json`.
"""
from __future__ import annotations

from collections import Counter, defaultdict
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import subprocess
from typing import Any

from app.local.ghost_diff import extract_reverted_commit_signatures
from app.local.github_prs import fetch_closed_unmerged_prs
from app.local.pins import normalize_rel_path

INDEX_VERSION = 2
DEFAULT_MAX_COMMITS = 500
INDEX_REL_PATH = Path(".codewhy") / "index.json"

_RECORD_SEP = "\x1e"
_FIELD_SEP = "\x1f"

_REVERT_SUBJECT_RE = re.compile(r'^(?:revert\s+"(.+)"|revert[:\s]+(.+))', re.IGNORECASE)
_REVERT_SHA_RE = re.compile(r"This reverts commit\s+([0-9a-f]{7,40})", re.IGNORECASE)
_PR_REF_RE = re.compile(r"#(\d{1,7})\b")
_FIX_KEYWORDS_RE = re.compile(
    r"\b(fix|fixes|fixed|bug|regress|regression|revert|hotfix|crash|race|leak|deadlock|workaround)\b",
    re.IGNORECASE,
)
_SCAR_COMMENT_RE = re.compile(
    r"(?:^|\s)(?:#|//|/\*|\*|--)\s*"
    r"(?:DO NOT (?:REMOVE|DELETE|CHANGE|TOUCH|SIMPLIFY)|WORKAROUND|HACK|INVARIANT|REGRESSION|REVERTED|CAREFUL|WARNING|NEVER REMOVE)"
    r"[:\s-]+(.{8,180})",
    re.IGNORECASE,
)

_BOT_NAMES = frozenset({
    "dependabot",
    "dependabot[bot]",
    "renovate",
    "renovate[bot]",
    "github-actions",
    "github-actions[bot]",
    "codecov",
    "codecov[bot]",
    "web-flow",
    "bors",
    "stale[bot]",
    "pre-commit-ci[bot]",
})

_SKIP_DIRS = frozenset({
    ".git",
    ".codewhy",
    "node_modules",
    ".venv",
    "venv",
    "__pycache__",
    "dist",
    "build",
    ".next",
    ".vite",
    "vendor",
    "target",
    "coverage",
    ".pytest_cache",
})

_SCANNABLE_EXTS = frozenset({
    ".py", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs",
    ".go", ".rs", ".java", ".kt", ".rb", ".php", ".c", ".cc", ".cpp", ".h", ".hpp",
    ".cs", ".swift", ".sh", ".bash", ".sql", ".yaml", ".yml", ".toml",
})


def _is_bot(name: str, email: str = "") -> bool:
    clean = (name or "").strip().lower()
    mail = (email or "").strip().lower()
    if not clean or clean in _BOT_NAMES:
        return True
    if clean.endswith("[bot]") or clean.endswith("-bot") or "bot@" in mail:
        return True
    return False


def _run_git(repo_root: Path, args: list[str], timeout_s: int = 20) -> str:
    proc = subprocess.run(
        ["git", *args],
        cwd=str(repo_root),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout_s,
        check=False,
    )
    if proc.returncode != 0:
        return ""
    return proc.stdout or ""


def find_repo_root(start: Path | None = None) -> Path:
    """Resolve the enclosing git repository root, or raise ValueError."""
    base = (start or Path.cwd()).resolve()
    out = _run_git(base, ["rev-parse", "--show-toplevel"]).strip()
    if not out:
        raise ValueError(f"Not inside a git repository: {base}")
    return Path(out).resolve()


def get_head_sha(repo_root: Path) -> str:
    return _run_git(repo_root, ["rev-parse", "HEAD"]).strip()


def get_current_branch(repo_root: Path) -> str:
    branch = _run_git(repo_root, ["rev-parse", "--abbrev-ref", "HEAD"]).strip()
    return branch or "HEAD"


def _scan_defensive_comments(repo_root: Path, max_files: int = 400) -> list[dict[str, Any]]:
    """Scan tracked source files for explicit defensive scar-tissue comments."""
    tracked_raw = _run_git(repo_root, ["ls-files"])
    if not tracked_raw:
        return []

    scars: list[dict[str, Any]] = []
    scanned = 0
    for rel in tracked_raw.splitlines():
        if scanned >= max_files or len(scars) >= 250:
            break
        norm = normalize_rel_path(rel)
        parts = norm.split("/")
        if any(p in _SKIP_DIRS for p in parts[:-1]):
            continue
        fpath = repo_root / norm
        if fpath.suffix.lower() not in _SCANNABLE_EXTS or not fpath.is_file():
            continue
        try:
            if fpath.stat().st_size > 256 * 1024:
                continue
            lines = fpath.read_text(encoding="utf-8", errors="replace").splitlines()
        except OSError:
            continue
        scanned += 1
        for lineno, line in enumerate(lines, start=1):
            m = _SCAR_COMMENT_RE.search(line)
            if m:
                scars.append({
                    "file": norm,
                    "line": lineno,
                    "quote": line.strip()[:220],
                })
                if len(scars) >= 250:
                    break
    return scars


def scan_repository(
    repo_root: Path,
    max_commits: int = DEFAULT_MAX_COMMITS,
    save: bool = True,
    with_prs: bool = False,
) -> dict[str, Any]:
    """Scan local git history for reverts, fix hotspots, owners, and defensive comments."""
    root = find_repo_root(repo_root)
    head_sha = get_head_sha(root)
    branch = get_current_branch(root)

    fmt = f"{_RECORD_SEP}%H{_FIELD_SEP}%an{_FIELD_SEP}%ae{_FIELD_SEP}%aI{_FIELD_SEP}%s{_FIELD_SEP}%b{_FIELD_SEP}"
    raw_log = _run_git(
        root,
        ["log", f"-n{max_commits}", "--no-merges", f"--format={fmt}", "--name-only"],
        timeout_s=30,
    )

    reverts: list[dict[str, Any]] = []
    commits_compact: list[dict[str, Any]] = []
    file_total_commits: Counter[str] = Counter()
    file_fix_commits: Counter[str] = Counter()
    file_revert_count: Counter[str] = Counter()
    file_authors: dict[str, Counter[str]] = defaultdict(Counter)
    file_author_last: dict[tuple[str, str], str] = {}
    repo_authors: Counter[str] = Counter()
    top_dirs: Counter[str] = Counter()
    ext_counts: Counter[str] = Counter()

    records = [r for r in raw_log.split(_RECORD_SEP) if r.strip()]
    for rec in records:
        parts = rec.split(_FIELD_SEP)
        if len(parts) < 7:
            continue
        sha, author, email, date_iso, subject, body, files_blob = parts[:7]
        sha = sha.strip()
        author = author.strip()
        email = email.strip()
        date_iso = date_iso.strip()
        subject = subject.strip()
        body = body.strip()
        touched = [
            normalize_rel_path(line)
            for line in files_blob.splitlines()
            if line.strip()
        ]
        if not sha:
            continue

        is_human = not _is_bot(author, email)
        if is_human:
            repo_authors[author] += 1

        is_revert = bool(_REVERT_SUBJECT_RE.search(subject) or _REVERT_SHA_RE.search(body))
        is_fix = bool(_FIX_KEYWORDS_RE.search(subject))

        for f in touched:
            file_total_commits[f] += 1
            if is_fix:
                file_fix_commits[f] += 1
            if is_revert:
                file_revert_count[f] += 1
            if is_human:
                file_authors[f][author] += 1
                key = (f, author)
                if key not in file_author_last or date_iso > file_author_last[key]:
                    file_author_last[key] = date_iso

        pr_match = _PR_REF_RE.search(f"{subject} {body}")
        pr_number = int(pr_match.group(1)) if pr_match else None

        if is_revert:
            orig_sha_m = _REVERT_SHA_RE.search(body)
            orig_full = orig_sha_m.group(1) if orig_sha_m else None
            quote_text = subject
            if body:
                first_body_line = next((ln.strip() for ln in body.splitlines() if ln.strip()), "")
                if first_body_line and first_body_line != subject:
                    quote_text = f"{subject} — {first_body_line}"
            reverted_sigs = (
                extract_reverted_commit_signatures(root, orig_full)
                if orig_full and len(reverts) < 25
                else {}
            )
            reverts.append({
                "sha": sha[:10],
                "full_sha": sha,
                "reverted_sha": orig_full[:10] if orig_full else None,
                "date": date_iso,
                "author": author,
                "subject": subject,
                "quote": quote_text[:280],
                "pr_number": pr_number,
                "files": touched[:25],
                "reverted_signatures": reverted_sigs,
            })

        commits_compact.append({
            "sha": sha[:10],
            "date": date_iso,
            "author": author,
            "subject": subject[:180],
            "is_revert": is_revert,
            "is_fix": is_fix,
            "pr_number": pr_number,
            "files": touched[:12],
        })

    # Tracked directory & language map for `codewhy onboard`
    tracked_files = [
        normalize_rel_path(line)
        for line in _run_git(root, ["ls-files"]).splitlines()
        if line.strip()
    ]
    for f in tracked_files:
        parts = f.split("/")
        top = parts[0] if len(parts) > 1 else "(root)"
        top_dirs[top] += 1
        ext = Path(f).suffix.lower()
        if ext:
            ext_counts[ext] += 1

    # Build per-file summary (only files with commits)
    files_meta: dict[str, dict[str, Any]] = {}
    for f, total in file_total_commits.items():
        owners = [
            {
                "author": auth,
                "commits": cnt,
                "last_active": file_author_last.get((f, auth), ""),
            }
            for auth, cnt in file_authors[f].most_common(3)
        ]
        files_meta[f] = {
            "commits": total,
            "fix_commits": file_fix_commits.get(f, 0),
            "revert_commits": file_revert_count.get(f, 0),
            "owners": owners,
        }

    defensive_comments = _scan_defensive_comments(root)
    closed_prs = fetch_closed_unmerged_prs(root) if with_prs else []

    index: dict[str, Any] = {
        "version": INDEX_VERSION,
        "repo_name": root.name,
        "repo_root": str(root),
        "branch": branch,
        "head_sha": head_sha,
        "scanned_at": datetime.now(timezone.utc).isoformat(),
        "commits_scanned": len(commits_compact),
        "tracked_files_count": len(tracked_files),
        "top_directories": [{"name": d, "files": c} for d, c in top_dirs.most_common(12)],
        "top_extensions": [{"ext": e, "files": c} for e, c in ext_counts.most_common(8)],
        "top_maintainers": [{"author": a, "commits": c} for a, c in repo_authors.most_common(6)],
        "reverts": reverts,
        "closed_prs": closed_prs,
        "defensive_comments": defensive_comments,
        "files": files_meta,
        "commits": commits_compact,
    }

    if save:
        idx_path = root / INDEX_REL_PATH
        idx_path.parent.mkdir(parents=True, exist_ok=True)
        idx_path.write_text(json.dumps(index, indent=2), encoding="utf-8")

    return index


def load_or_scan_index(
    repo_root: Path,
    max_commits: int = DEFAULT_MAX_COMMITS,
    auto_refresh: bool = True,
) -> dict[str, Any]:
    """Load `.codewhy/index.json`, refreshing automatically if missing or HEAD moved."""
    root = find_repo_root(repo_root)
    idx_path = root / INDEX_REL_PATH
    current_head = get_head_sha(root)

    if idx_path.is_file():
        try:
            data = json.loads(idx_path.read_text(encoding="utf-8"))
            if (
                isinstance(data, dict)
                and data.get("version") == INDEX_VERSION
                and (not auto_refresh or data.get("head_sha") == current_head)
            ):
                return data
        except (OSError, ValueError):
            pass

    return scan_repository(root, max_commits=max_commits, save=True)
