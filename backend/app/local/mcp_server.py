"""Slim zero-dependency local MCP server (stdio JSON-RPC 2.0).

Runs directly against the local git repository with zero external server,
zero Neo4j, and zero LLM calls. Cold start < 40ms.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import sys
from typing import Any

from app.local import __version__
from app.local.engine import (
    build_onboard_brief,
    check_before_edit,
    check_if_tried,
    line_why,
)

SUPPORTED_PROTOCOLS = ("2025-03-26", "2024-11-05")

INSTRUCTIONS = (
    "CodeWhy Local provides zero-noise, verbatim git scar-tissue guardrails for this repository. "
    "Before editing unfamiliar or critical files, call `check_before_edit`. "
    "If it returns `STOP` or `WARN`, share the verbatim revert/pin evidence with the user before proceeding. "
    "When it returns `CLEAR`, proceed without extra noise. "
    "Use `check_if_tried` to check whether a feature/approach was previously reverted, "
    "`line_why` to inspect why specific lines exist, and `repo_onboard` to understand a new repository."
)

TOOLS: list[dict[str, Any]] = [
    {
        "name": "check_before_edit",
        "description": (
            "Zero-noise pre-edit guardrail check. Checks .codewhy.yaml pins, past git reverts, "
            "Ghost Diff revert signature matches (when `diff` is passed), closed/rejected PRs, "
            "defensive scar comments, and bug-fix churn hotspots. Returns CLEAR silently when clean, "
            "or WARN/STOP with verbatim evidence."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "files": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "Repo-relative or absolute file paths you plan to modify.",
                },
                "diff": {
                    "type": "string",
                    "description": "Optional unified git diff to also extract touched paths from.",
                },
            },
            "required": ["files"],
        },
    },
    {
        "name": "check_if_tried",
        "description": (
            "Check whether an idea, feature, flag, or refactor was already attempted, reverted, "
            "rejected in a closed unmerged PR, or pinned in this repository."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "Keywords or short description of the change you are considering.",
                },
            },
            "required": ["query"],
        },
    },
    {
        "name": "line_why",
        "description": (
            "Explain why a specific line or line range exists using `git log -L`, returning verbatim commit messages."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "file": {"type": "string", "description": "Repo-relative file path."},
                "start_line": {"type": "integer", "minimum": 1},
                "end_line": {"type": "integer", "minimum": 1},
            },
            "required": ["file", "start_line"],
        },
    },
    {
        "name": "repo_onboard",
        "description": (
            "Return a 30-second grounded onboarding brief for this repository: directory map, "
            "top bug-fix hotspots, recent reverts, pinned rules, and active human maintainers."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {},
        },
    },
]


def handle_tool_call(repo_root: Path, name: str, arguments: dict[str, Any]) -> dict[str, Any]:
    if name == "check_before_edit":
        files = [str(f) for f in (arguments.get("files") or [])]
        diff_text = str(arguments.get("diff") or "")
        return check_before_edit(repo_root, files=files, diff_text=diff_text)

    if name == "check_if_tried":
        return check_if_tried(repo_root, query=str(arguments.get("query") or ""))

    if name == "line_why":
        file_path = str(arguments.get("file") or "")
        start_line = int(arguments.get("start_line") or 1)
        end_raw = arguments.get("end_line")
        end_line = int(end_raw) if end_raw is not None else None
        return line_why(repo_root, file_path=file_path, start_line=start_line, end_line=end_line)

    if name == "repo_onboard":
        return build_onboard_brief(repo_root)

    raise ValueError(f"Unknown local MCP tool: {name}")


def handle_jsonrpc(repo_root: Path, req: dict[str, Any]) -> dict[str, Any] | None:
    method = req.get("method")
    req_id = req.get("id")
    if "id" not in req or req_id is None or (isinstance(method, str) and method.startswith("notifications/")):
        return None

    params = req.get("params") or {}
    if not isinstance(params, dict):
        params = {}

    if method == "initialize":
        requested = str(params.get("protocolVersion") or "")
        negotiated = requested if requested in SUPPORTED_PROTOCOLS else SUPPORTED_PROTOCOLS[0]
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "protocolVersion": negotiated,
                "capabilities": {"tools": {"listChanged": False}},
                "serverInfo": {"name": "codewhy-local", "version": __version__},
                "instructions": INSTRUCTIONS,
            },
        }

    if method == "ping":
        return {"jsonrpc": "2.0", "id": req_id, "result": {}}

    if method == "tools/list":
        return {"jsonrpc": "2.0", "id": req_id, "result": {"tools": TOOLS}}

    if method == "tools/call":
        tool_name = str(params.get("name") or "")
        arguments = params.get("arguments") or {}
        if not isinstance(arguments, dict):
            arguments = {}
        try:
            payload = handle_tool_call(repo_root, tool_name, arguments)
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [{"type": "text", "text": json.dumps(payload, indent=2)}],
                    "isError": False,
                },
            }
        except Exception as exc:  # noqa: BLE001
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [{"type": "text", "text": json.dumps({"error": str(exc)})}],
                    "isError": True,
                },
            }

    return {
        "jsonrpc": "2.0",
        "id": req_id,
        "error": {"code": -32601, "message": f"Method not found: {method}"},
    }


def serve_stdio(repo_root: Path | None = None) -> int:
    root = repo_root or Path(os.environ.get("CODEWHY_REPO_ROOT") or Path.cwd())
    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except json.JSONDecodeError:
            resp = {
                "jsonrpc": "2.0",
                "id": None,
                "error": {"code": -32700, "message": "Parse error"},
            }
        else:
            if not isinstance(req, dict):
                resp = {
                    "jsonrpc": "2.0",
                    "id": None,
                    "error": {"code": -32600, "message": "Invalid Request"},
                }
            else:
                resp = handle_jsonrpc(root, req)
        if resp is not None:
            sys.stdout.write(json.dumps(resp) + "\n")
            sys.stdout.flush()
    return 0
