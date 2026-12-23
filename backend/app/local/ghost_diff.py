"""Ghost Diff Revert Matcher — detects when a new diff re-introduces reverted code/symbols.

100% Python stdlib, zero LLM calls. Compares added lines & symbols in the developer's
staged/proposed diff against the original patch of past reverted commits.
"""
from __future__ import annotations

from pathlib import Path
import re
import subprocess
from typing import Any

from app.local.pins import normalize_rel_path

_CONST_OR_IDENT_RE = re.compile(r"\b([A-Z][A-Z0-9_]{2,}|[a-zA-Z_][a-zA-Z0-9_]{4,})\b")
_ASSIGN_RE = re.compile(r"^\s*(?:const|let|var|export\s+const)?\s*([A-Za-z_][A-Za-z0-9_]{2,})\s*=\s*([^;\n#]{1,40})")
_DEF_RE = re.compile(r"^\s*(?:def|class|function|async\s+def|async\s+function)\s+([A-Za-z_][A-Za-z0-9_]{2,})")

_NOISE_IDENTS = frozenset({
    "return", "import", "from", "const", "export", "default", "function", "async",
    "await", "class", "false", "true", "none", "null", "undefined", "string",
    "number", "boolean", "object", "array", "print", "console", "logger", "error",
    "value", "result", "items", "index", "count", "length", "props", "state",
    "config", "settings", "options", "params", "request", "response", "client",
    "self", "super", "raise", "except", "finally", "while", "break", "continue",
})


def extract_added_signatures_by_file(diff_text: str) -> dict[str, dict[str, set[str]]]:
    """Parse unified diff into per-file sets of added symbols, assignments, and normalized lines."""
    by_file: dict[str, dict[str, set[str]]] = {}
    current_file: str | None = None

    for raw_line in (diff_text or "").splitlines():
        if raw_line.startswith("+++ "):
            path_part = raw_line[4:].strip()
            if path_part == "/dev/null":
                current_file = None
            else:
                current_file = normalize_rel_path(path_part)
                by_file.setdefault(current_file, {"symbols": set(), "assignments": set(), "lines": set()})
            continue
        if current_file is None or not raw_line.startswith("+") or raw_line.startswith("+++"):
            continue

        code_line = raw_line[1:].strip()
        if not code_line or code_line.startswith(("#", "//", "/*", "*")):
            continue

        bucket = by_file[current_file]
        if len(code_line) >= 12:
            bucket["lines"].add(re.sub(r"\s+", " ", code_line))

        m_def = _DEF_RE.match(code_line)
        if m_def:
            bucket["symbols"].add(m_def.group(1))

        m_assign = _ASSIGN_RE.match(code_line)
        if m_assign:
            lhs = m_assign.group(1)
            rhs = re.sub(r"\s+", " ", m_assign.group(2).strip())
            bucket["assignments"].add(f"{lhs}={rhs}")
            bucket["symbols"].add(lhs)

        for tok in _CONST_OR_IDENT_RE.findall(code_line):
            if tok.lower() not in _NOISE_IDENTS:
                bucket["symbols"].add(tok)

    return by_file


def extract_reverted_commit_signatures(repo_root: Path, reverted_sha: str) -> dict[str, dict[str, list[str]]]:
    """Inspect the original commit that was reverted (`git show <reverted_sha>`)."""
    if not reverted_sha:
        return {}
    proc = subprocess.run(
        ["git", "show", "--unified=0", "--format=", reverted_sha],
        cwd=str(repo_root),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=10,
        check=False,
    )
    if proc.returncode != 0 or not proc.stdout:
        return {}
    sigs = extract_added_signatures_by_file(proc.stdout)
    return {
        f: {
            "symbols": sorted(v["symbols"])[:40],
            "assignments": sorted(v["assignments"])[:20],
            "lines": sorted(v["lines"])[:25],
        }
        for f, v in sigs.items()
    }


def find_ghost_diff_matches(
    diff_text: str,
    reverts: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Compare a proposed unified diff against cached signatures of reverted commits."""
    if not diff_text or not reverts:
        return []

    proposed = extract_added_signatures_by_file(diff_text)
    if not proposed:
        return []

    matches: list[dict[str, Any]] = []
    for rev in reverts:
        rev_sigs: dict[str, dict[str, list[str]]] = rev.get("reverted_signatures") or {}
        if not rev_sigs:
            continue
        for fpath, p_bucket in proposed.items():
            # Match exact or suffix path
            r_bucket = rev_sigs.get(fpath)
            if r_bucket is None:
                for rf, rb in rev_sigs.items():
                    if rf.endswith(f"/{fpath}") or fpath.endswith(f"/{rf}"):
                        r_bucket = rb
                        break
            if not r_bucket:
                continue

            overlap_assigns = sorted(p_bucket["assignments"] & set(r_bucket.get("assignments") or []))
            overlap_lines = sorted(p_bucket["lines"] & set(r_bucket.get("lines") or []))
            overlap_syms = sorted(p_bucket["symbols"] & set(r_bucket.get("symbols") or []))

            # Trigger only on strong evidence: exact assignment/line match OR >=2 shared non-noise symbols
            if overlap_assigns or overlap_lines or len(overlap_syms) >= 2:
                matches.append({
                    "file": fpath,
                    "revert_sha": rev.get("sha", ""),
                    "reverted_sha": rev.get("reverted_sha"),
                    "pr_number": rev.get("pr_number"),
                    "quote": rev.get("quote", rev.get("subject", "")),
                    "matched_assignments": overlap_assigns[:5],
                    "matched_lines": overlap_lines[:3],
                    "matched_symbols": overlap_syms[:8],
                })

    return matches
