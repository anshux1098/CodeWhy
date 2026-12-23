"""One-command IDE setup (`codewhy setup-ide`) for Cursor, Claude Code, Antigravity, and VS Code.

Idempotently merges the slim local `codewhy-local` MCP server into project config files
without overwriting existing MCP servers or user settings.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Sequence

from app.local.scanner import find_repo_root

CLIENT_CONFIG_PATHS: dict[str, tuple[str, str]] = {
    # client -> (relative path, top-level JSON key)
    "claude": (".mcp.json", "mcpServers"),
    "antigravity": (".mcp.json", "mcpServers"),
    "cursor": (".cursor/mcp.json", "mcpServers"),
    "vscode": (".vscode/mcp.json", "servers"),
}


def _read_json_obj(path: Path) -> dict[str, Any]:
    if not path.is_file():
        return {}
    try:
        loaded = json.loads(path.read_text(encoding="utf-8"))
        return loaded if isinstance(loaded, dict) else {}
    except (OSError, ValueError):
        return {}


def _server_entry(top_key: str, command: str) -> dict[str, Any]:
    entry: dict[str, Any] = {
        "command": command,
        "args": ["mcp", "--repo", "."],
    }
    if top_key == "servers":
        entry["type"] = "stdio"
    return entry


def setup_ide_configs(
    repo_root: Path,
    clients: Sequence[str] = ("claude", "cursor", "vscode"),
    command: str = "codewhy",
    with_claude_hook: bool = False,
    dry_run: bool = False,
) -> dict[str, Any]:
    """Write or update slim local MCP configs and optional Claude Code PreToolUse hook."""
    root = find_repo_root(repo_root)
    written: list[dict[str, str]] = []
    seen_paths: set[str] = set()

    for client in clients:
        key = client.strip().lower()
        if key not in CLIENT_CONFIG_PATHS:
            raise ValueError(f"Unsupported client {client!r}; choose from {', '.join(CLIENT_CONFIG_PATHS)}")
        rel_path, top_key = CLIENT_CONFIG_PATHS[key]
        if rel_path in seen_paths:
            continue
        seen_paths.add(rel_path)

        target = root / rel_path
        data = _read_json_obj(target)
        servers = data.get(top_key)
        if not isinstance(servers, dict):
            servers = {}
        servers["codewhy-local"] = _server_entry(top_key, command)
        data[top_key] = servers

        if not dry_run:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
        written.append({"client": key, "path": str(target), "server": "codewhy-local"})

    hook_path: str | None = None
    if with_claude_hook:
        settings_target = root / ".claude" / "settings.json"
        settings_data = _read_json_obj(settings_target)
        hooks = settings_data.get("hooks")
        if not isinstance(hooks, dict):
            hooks = {}
        pre_tool = hooks.get("PreToolUse")
        if not isinstance(pre_tool, list):
            pre_tool = []

        hook_cmd = f"{command} hook-pre-edit --repo ."
        already = any(
            isinstance(item, dict)
            and any(
                isinstance(h, dict) and h.get("command") == hook_cmd
                for h in (item.get("hooks") or [])
            )
            for item in pre_tool
        )
        if not already:
            pre_tool.append({
                "matcher": "Edit|Write|MultiEdit",
                "hooks": [{"type": "command", "command": hook_cmd}],
            })
        hooks["PreToolUse"] = pre_tool
        settings_data["hooks"] = hooks

        if not dry_run:
            settings_target.parent.mkdir(parents=True, exist_ok=True)
            settings_target.write_text(json.dumps(settings_data, indent=2) + "\n", encoding="utf-8")
        hook_path = str(settings_target)

    return {
        "repo": root.name,
        "dry_run": dry_run,
        "configs": written,
        "claude_hook": hook_path,
    }
