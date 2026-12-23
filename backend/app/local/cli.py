"""Zero-infra `codewhy` CLI: init, onboard, check, tried, why, hook-pre-edit, mcp."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
from typing import Any, Sequence

from app.local import __version__
from app.local.engine import (
    build_onboard_brief,
    check_before_edit,
    check_if_tried,
    get_staged_diff_and_files,
    line_why,
    sync_rules_file,
)
from app.local.ide_setup import setup_ide_configs
from app.local.mcp_server import serve_stdio
from app.local.pr_comment import build_pr_comment
from app.local.scanner import DEFAULT_MAX_COMMITS, find_repo_root, scan_repository


def _print_json(data: Any) -> None:
    sys.stdout.write(json.dumps(data, indent=2) + "\n")


def _cmd_init(args: argparse.Namespace) -> int:
    root = find_repo_root(Path(args.repo))
    index = scan_repository(root, max_commits=args.max_commits, save=True, with_prs=bool(args.with_prs))
    if args.json:
        _print_json({
            "repo": index["repo_name"],
            "index_path": str(root / ".codewhy" / "index.json"),
            "commits_scanned": index["commits_scanned"],
            "reverts": len(index["reverts"]),
            "closed_prs": len(index.get("closed_prs") or []),
            "defensive_comments": len(index["defensive_comments"]),
        })
        return 0

    print(f"CodeWhy initialized for {index['repo_name']} ({index['branch']} @ {index['head_sha'][:10]})")
    print(f"  Scanned:    {index['commits_scanned']} commits | {index['tracked_files_count']} tracked files")
    print(f"  Reverts:    {len(index['reverts'])} revert commit(s) indexed (with Ghost Diff signatures)")
    if args.with_prs:
        print(f"  Closed PRs: {len(index.get('closed_prs') or [])} rejected/unmerged PR(s) via `gh`")
    print(f"  Scars:      {len(index['defensive_comments'])} defensive comment anchor(s) found")
    print(f"  Index:      {root / '.codewhy' / 'index.json'}")
    print("\nNext steps:")
    print("  codewhy onboard                 # 30-second repo briefing")
    print("  codewhy check --staged          # check staged git diff + Ghost Diff revert match")
    print('  codewhy tried "retry backoff"   # check reverts, closed PRs, pins & history')
    print("  codewhy sync-rules              # sync top guardrails into AGENTS.md / CLAUDE.md")
    print("  codewhy mcp                     # start slim local MCP server (stdio)")
    return 0


def _cmd_onboard(args: argparse.Namespace) -> int:
    root = find_repo_root(Path(args.repo))
    brief = build_onboard_brief(root, max_commits=args.max_commits)
    if args.json:
        _print_json(brief)
        return 0

    print(f"=== CodeWhy Onboard: {brief['repo']} ({brief['branch']} @ {brief['head_sha']}) ===")
    print(f"Scanned {brief['commits_scanned']} commits across {brief['tracked_files_count']} tracked files.")

    if brief["top_directories"]:
        dirs_str = ", ".join(f"{d['name']} ({d['files']})" for d in brief["top_directories"][:8])
        print(f"\nTop directories:\n  {dirs_str}")

    if brief["top_maintainers"]:
        maint_str = ", ".join(f"{m['author']} ({m['commits']})" for m in brief["top_maintainers"][:5])
        print(f"\nActive maintainers:\n  {maint_str}")

    if brief["pinned_rules"]:
        print(f"\nPinned rules (.codewhy.yaml — {brief['pinned_rules_count']}):")
        for rule in brief["pinned_rules"][:6]:
            print(f"  [{rule['severity'].upper()}] {rule['id']} ({', '.join(rule['paths'])}): {rule['reason']}")

    if brief["recent_reverts"]:
        print(f"\nRecent reverts ({brief['reverts_count']} total):")
        for rev in brief["recent_reverts"][:5]:
            print(f"  - {rev['sha']} ({rev['date'][:10]} by {rev['author']}): {rev['subject']}")
    else:
        print("\nRecent reverts: none in scanned window.")

    if brief["hotspot_files"]:
        print("\nTop scar-tissue / bug-fix hotspots:")
        for h in brief["hotspot_files"][:6]:
            rev_note = f", {h['revert_commits']} revert(s)" if h["revert_commits"] else ""
            owner_note = f" · owner: {h['top_owner']}" if h["top_owner"] else ""
            print(f"  - {h['file']} ({h['fix_commits']} fixes{rev_note}{owner_note})")
    return 0


def _cmd_check(args: argparse.Namespace) -> int:
    root = find_repo_root(Path(args.repo))
    files: list[str] = list(args.files or [])
    diff_text = ""
    if args.staged or not files:
        staged_files, diff_text = get_staged_diff_and_files(root)
        files = [*files, *staged_files]

    result = check_before_edit(root, files=files, diff_text=diff_text, max_commits=args.max_commits)
    if args.json:
        _print_json(result)
    else:
        verdict = result["verdict"]
        if verdict == "CLEAR":
            if not args.quiet:
                print(f"CLEAR ({result['files_checked']} file(s) checked — zero scar tissue found).")
            return 0
        print(f"CodeWhy {verdict} ({len(result['findings'])}/{result['files_checked']} file(s) flagged):")
        for finding in result["findings"]:
            print(f"\n  [{finding['verdict']}] {finding['file']}")
            for reason in finding["reasons"]:
                print(f"    • {reason}")
        if result["who_to_ask"]:
            ask_str = ", ".join(f"{o['author']} ({o['commits']} commits)" for o in result["who_to_ask"])
            print(f"\n  Who to ask: {ask_str}")

    if result["verdict"] == "STOP" and not args.no_fail:
        return 2
    return 0


def _cmd_tried(args: argparse.Namespace) -> int:
    root = find_repo_root(Path(args.repo))
    query = " ".join(args.query).strip()
    result = check_if_tried(root, query=query, max_commits=args.max_commits)
    if args.json:
        _print_json(result)
        return 0

    print(f"CodeWhy Tried Check [{result['verdict']}] for: {query!r}")
    if result["reverted_matches"]:
        print("\nReverted matches (STOP & read before re-trying):")
        for rev in result["reverted_matches"]:
            print(f"  - {rev['sha']} ({rev['date'][:10]} by {rev['author']}): {rev['quote']}")
    if result.get("closed_pr_matches"):
        print("\nClosed / rejected PR matches (already tried & not merged):")
        for pr in result["closed_pr_matches"]:
            print(f"  - PR #{pr['number']} ({pr['closed_at'][:10]} by {pr['author']}): {pr['title']} — {pr['quote']}")
    if result["pinned_matches"]:
        print("\nPinned rules (.codewhy.yaml):")
        for p in result["pinned_matches"]:
            print(f"  - [{p['severity'].upper()}] {p['id']}: {p['reason']}")
    if result["commit_matches"]:
        print("\nRelated prior commits:")
        for c in result["commit_matches"][:5]:
            print(f"  - {c['sha']} ({c['date'][:10]} by {c['author']}): {c['subject']}")
    if result["comment_matches"]:
        print("\nDefensive comments in code:")
        for s in result["comment_matches"]:
            print(f"  - {s['file']}:{s['line']} — {s['quote']}")
    if result["verdict"] == "NO_PRIOR_RECORD":
        print("  No matching reverts, pins, or commits found in scanned history.")
    return 0


def _cmd_why(args: argparse.Namespace) -> int:
    root = find_repo_root(Path(args.repo))
    result = line_why(root, file_path=args.file, start_line=args.start_line, end_line=args.end_line)
    if args.json:
        _print_json(result)
        return 0

    print(f"CodeWhy Line History: {result['file']}:{result.get('start_line')}-{result.get('end_line')}")
    if not result.get("history"):
        print(f"  {result.get('note') or result.get('error') or 'No history found.'}")
        return 0
    for item in result["history"]:
        print(f"\n  {item['sha']} ({item['date'][:10]} by {item['author']}): {item['subject']}")
        if item["body"]:
            for ln in item["body"].splitlines()[:4]:
                print(f"    {ln}")
    return 0


def _extract_hook_paths(payload: dict[str, Any]) -> list[str]:
    """Extract target file path(s) from Claude Code / Cursor PreToolUse JSON payloads."""
    tool_input = payload.get("tool_input") if isinstance(payload.get("tool_input"), dict) else payload
    paths: list[str] = []
    for key in ("file_path", "path", "TargetFile", "AbsolutePath", "file"):
        val = tool_input.get(key)
        if isinstance(val, str) and val.strip():
            paths.append(val.strip())
    raw_files = tool_input.get("files")
    if isinstance(raw_files, list):
        paths.extend(str(f).strip() for f in raw_files if str(f).strip())
    return paths


def _cmd_hook_pre_edit(args: argparse.Namespace) -> int:
    """PreToolUse hook: silent (exit 0) on CLEAR; warns/blocks on WARN/STOP."""
    raw = sys.stdin.read().strip()
    if not raw:
        return 0
    try:
        payload = json.loads(raw)
    except json.JSONDecodeError:
        return 0
    if not isinstance(payload, dict):
        return 0

    files = _extract_hook_paths(payload)
    if not files:
        return 0

    try:
        root = find_repo_root(Path(args.repo))
    except ValueError:
        return 0

    result = check_before_edit(root, files=files, max_commits=args.max_commits)
    verdict = result["verdict"]
    if verdict == "CLEAR":
        return 0

    lines = [f"CodeWhy Guardrail [{verdict}] before editing {', '.join(f['file'] for f in result['findings'])}:"]
    for finding in result["findings"]:
        for reason in finding["reasons"]:
            lines.append(f"  - {finding['file']}: {reason}")
    if result["who_to_ask"]:
        lines.append("  Who to ask: " + ", ".join(o["author"] for o in result["who_to_ask"]))
    message = "\n".join(lines)

    if verdict == "STOP" and args.block:
        sys.stderr.write(message + "\n")
        return 2

    sys.stdout.write(json.dumps({"systemMessage": message}) + "\n")
    return 0


def _cmd_sync_rules(args: argparse.Namespace) -> int:
    root = find_repo_root(Path(args.repo))
    res = sync_rules_file(
        root,
        target_filename=args.file,
        max_commits=args.max_commits,
        dry_run=bool(args.dry_run),
    )
    if args.json:
        _print_json(res)
        return 0
    if args.dry_run:
        print(res["block"])
        return 0
    print(f"CodeWhy {res['action']} managed guardrail block in {res['file']}")
    return 0


def _cmd_pr_comment(args: argparse.Namespace) -> int:
    root = find_repo_root(Path(args.repo))
    res = build_pr_comment(
        root,
        base_ref=args.base,
        files=args.files if args.files else None,
        always=bool(args.always),
        max_commits=args.max_commits,
    )
    if args.out:
        Path(args.out).write_text(res["markdown"], encoding="utf-8")
    if args.json:
        _print_json({k: v for k, v in res.items() if k != "result"})
    elif res["markdown"]:
        sys.stdout.write(res["markdown"])
    if res["verdict"] == "STOP" and not args.no_fail:
        return 2
    return 0


def _cmd_setup_ide(args: argparse.Namespace) -> int:
    root = find_repo_root(Path(args.repo))
    clients = args.clients or ["claude", "cursor", "vscode"]
    res = setup_ide_configs(
        root,
        clients=clients,
        command=args.command_bin,
        with_claude_hook=bool(args.with_hook),
        dry_run=bool(args.dry_run),
    )
    if args.json:
        _print_json(res)
        return 0
    verb = "Would write" if res["dry_run"] else "Configured"
    for cfg in res["configs"]:
        print(f"{verb} {cfg['server']} MCP config for {cfg['client']}: {cfg['path']}")
    if res["claude_hook"]:
        print(f"{verb} Claude Code PreToolUse hook: {res['claude_hook']}")
    return 0


def _cmd_mcp(args: argparse.Namespace) -> int:
    root = find_repo_root(Path(args.repo))
    return serve_stdio(root)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="codewhy",
        description="Zero-infra local git scar-tissue guardrail, repo onboarding, and slim MCP server.",
    )
    parser.add_argument("--version", action="version", version=f"codewhy {__version__}")

    sub = parser.add_subparsers(dest="command", required=True)

    def _add_common(p: argparse.ArgumentParser) -> None:
        p.add_argument("--repo", default=".", help="Path inside target git repository (default: .)")
        p.add_argument("--max-commits", type=int, default=DEFAULT_MAX_COMMITS, help="Commits to scan (default: 500)")
        p.add_argument("--json", action="store_true", help="Output structured JSON")

    p_init = sub.add_parser("init", help="Scan local git scar tissue and build .codewhy/index.json")
    _add_common(p_init)
    p_init.add_argument("--with-prs", action="store_true", help="Also mine closed/rejected PRs via local `gh` CLI")
    p_init.set_defaults(func=_cmd_init)

    p_onboard = sub.add_parser("onboard", help="30-second grounded onboarding brief for a repository")
    _add_common(p_onboard)
    p_onboard.set_defaults(func=_cmd_onboard)

    p_check = sub.add_parser("check", help="Check staged diff or file paths against reverts, pins, and scars")
    _add_common(p_check)
    p_check.add_argument("--staged", action="store_true", help="Inspect `git diff --staged`")
    p_check.add_argument("--files", nargs="*", help="Explicit file paths to check")
    p_check.add_argument("--quiet", action="store_true", help="Print nothing on CLEAR")
    p_check.add_argument("--no-fail", action="store_true", help="Exit 0 even on STOP")
    p_check.set_defaults(func=_cmd_check)

    p_tried = sub.add_parser("tried", help="Check if an idea or change was already tried or reverted")
    _add_common(p_tried)
    p_tried.add_argument("query", nargs="+", help="Keywords or short description of the planned change")
    p_tried.set_defaults(func=_cmd_tried)

    p_why = sub.add_parser("why", help="Explain why specific lines exist via `git log -L`")
    p_why.add_argument("file", help="Repo-relative file path")
    p_why.add_argument("start_line", type=int, help="Start line number (1-based)")
    p_why.add_argument("end_line", type=int, nargs="?", default=None, help="Optional end line number")
    p_why.add_argument("--repo", default=".", help="Path inside target git repository (default: .)")
    p_why.add_argument("--json", action="store_true", help="Output structured JSON")
    p_why.set_defaults(func=_cmd_why)

    p_hook = sub.add_parser("hook-pre-edit", help="Claude Code / Cursor PreToolUse hook reading JSON from stdin")
    p_hook.add_argument("--repo", default=".", help="Path inside target git repository (default: .)")
    p_hook.add_argument("--max-commits", type=int, default=DEFAULT_MAX_COMMITS)
    p_hook.add_argument("--block", action="store_true", help="Exit 2 on STOP to block the tool call")
    p_hook.set_defaults(func=_cmd_hook_pre_edit)

    p_sync = sub.add_parser("sync-rules", help="Idempotently sync top repo guardrails into AGENTS.md or CLAUDE.md")
    _add_common(p_sync)
    p_sync.add_argument("--file", default="AGENTS.md", help="Target markdown file (default: AGENTS.md)")
    p_sync.add_argument("--dry-run", action="store_true", help="Print the managed block without writing")
    p_sync.set_defaults(func=_cmd_sync_rules)

    p_pr = sub.add_parser("pr-comment", help="Generate zero-noise GitHub PR guardrail comment markdown")
    _add_common(p_pr)
    p_pr.add_argument("--base", default="origin/main", help="Base git ref to diff against (default: origin/main)")
    p_pr.add_argument("--files", nargs="*", help="Optional explicit file list instead of git diff")
    p_pr.add_argument("--out", default="", help="Optional output file path for the Markdown comment")
    p_pr.add_argument("--always", action="store_true", help="Emit comment even when verdict is CLEAR")
    p_pr.add_argument("--no-fail", action="store_true", help="Exit 0 even when verdict is STOP")
    p_pr.set_defaults(func=_cmd_pr_comment)

    p_ide = sub.add_parser("setup-ide", help="One-command slim MCP & optional Claude PreToolUse hook setup")
    p_ide.add_argument("--repo", default=".", help="Path inside target git repository (default: .)")
    p_ide.add_argument("--clients", nargs="*", help="Subset of: claude cursor vscode antigravity")
    p_ide.add_argument("--command-bin", default="codewhy", help="MCP binary command (default: codewhy)")
    p_ide.add_argument("--with-hook", action="store_true", help="Also install Claude Code PreToolUse hook in .claude/settings.json")
    p_ide.add_argument("--dry-run", action="store_true", help="Preview without writing files")
    p_ide.add_argument("--json", action="store_true", help="Output structured JSON")
    p_ide.set_defaults(func=_cmd_setup_ide)

    p_mcp = sub.add_parser("mcp", help="Start the slim zero-dependency local MCP server over stdio")
    p_mcp.add_argument("--repo", default=".", help="Path inside target git repository (default: .)")
    p_mcp.set_defaults(func=_cmd_mcp)

    return parser


def main(argv: Sequence[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        return int(args.func(args))
    except ValueError as exc:
        sys.stderr.write(f"error: {exc}\n")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
