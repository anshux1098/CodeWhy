"""CodeRabbit-style zero-noise PR comment generator for GitHub Actions & local diffs."""
from __future__ import annotations

from pathlib import Path
import subprocess
from typing import Any

from app.local.engine import check_before_edit
from app.local.pins import normalize_rel_path
from app.local.scanner import DEFAULT_MAX_COMMITS, find_repo_root

PR_COMMENT_MARKER = "<!-- codewhy-pr-guardrail -->"


def get_diff_against_base(repo_root: Path, base_ref: str) -> tuple[list[str], str]:
    """Read changed files and unified diff for `<base_ref>...HEAD`."""
    root = find_repo_root(repo_root)
    names_proc = subprocess.run(
        ["git", "diff", "--name-only", f"{base_ref}...HEAD"],
        cwd=str(root),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=15,
        check=False,
    )
    diff_proc = subprocess.run(
        ["git", "diff", "--unified=1", f"{base_ref}...HEAD"],
        cwd=str(root),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=20,
        check=False,
    )
    files = [
        normalize_rel_path(line)
        for line in (names_proc.stdout or "").splitlines()
        if line.strip()
    ]
    return files, (diff_proc.stdout or "")


def render_pr_comment_markdown(result: dict[str, Any], always: bool = False) -> str:
    """Render a crisp GitHub PR comment. Returns empty string on CLEAR unless always=True."""
    verdict = str(result.get("verdict") or "CLEAR")
    findings = result.get("findings") or []
    files_checked = int(result.get("files_checked") or 0)

    if verdict == "CLEAR":
        if not always:
            return ""
        return (
            f"{PR_COMMENT_MARKER}\n"
            f"### CodeWhy Pre-Change Check: `CLEAR`\n\n"
            f"Checked **{files_checked}** changed file(s) — zero past reverts, pinned rule violations, "
            f"or scar-tissue warnings found.\n"
        )

    badge = "STOP — Action Required" if verdict == "STOP" else "WARN — Review Context Before Merging"
    lines: list[str] = [
        PR_COMMENT_MARKER,
        f"### CodeWhy Pre-Change Guardrail · `{badge}`",
        "",
        f"Scanned **{files_checked}** changed file(s) in `{result.get('repo', 'repo')}` "
        f"and flagged **{len(findings)}** file(s) with historical scar tissue.",
        "",
    ]

    for finding in findings:
        fverdict = finding.get("verdict", "WARN")
        icon = "🛑" if fverdict == "STOP" else "⚠️"
        lines.append(f"#### {icon} `{finding['file']}` (`{fverdict}`)")
        for reason in finding.get("reasons") or []:
            lines.append(f"- {reason}")
        lines.append("")

    who = result.get("who_to_ask") or []
    if who:
        ask_list = ", ".join(f"**{o['author']}** ({o['commits']} commits)" for o in who)
        lines.append(f"> **Who to ask:** {ask_list}")
        lines.append("")

    lines.append("<sub>Generated locally by CodeWhy (zero-LLM, verbatim git evidence only).</sub>")
    return "\n".join(lines).rstrip() + "\n"


def build_pr_comment(
    repo_root: Path,
    base_ref: str = "origin/main",
    files: list[str] | None = None,
    diff_text: str | None = None,
    always: bool = False,
    max_commits: int = DEFAULT_MAX_COMMITS,
) -> dict[str, Any]:
    """Run check_before_edit against a PR base ref and render the Markdown comment."""
    root = find_repo_root(repo_root)
    if files is None and diff_text is None:
        changed_files, unified_diff = get_diff_against_base(root, base_ref)
    else:
        changed_files = list(files or [])
        unified_diff = diff_text or ""

    result = check_before_edit(
        root,
        files=changed_files,
        diff_text=unified_diff,
        max_commits=max_commits,
    )
    markdown = render_pr_comment_markdown(result, always=always)
    return {
        "verdict": result["verdict"],
        "files_checked": result["files_checked"],
        "flagged_files": len(result["findings"]),
        "should_comment": bool(markdown),
        "markdown": markdown,
        "result": result,
    }
