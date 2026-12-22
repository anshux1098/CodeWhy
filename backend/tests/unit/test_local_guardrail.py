from __future__ import annotations

import io
import json
from pathlib import Path
import subprocess
import sys

from app.local.cli import main as cli_main
from app.local.engine import (
    build_onboard_brief,
    check_before_edit,
    check_if_tried,
    line_why,
)
from app.local.mcp_server import handle_jsonrpc


def _git(repo: Path, *args: str) -> str:
    proc = subprocess.run(
        ["git", *args],
        cwd=str(repo),
        capture_output=True,
        text=True,
        check=True,
    )
    return proc.stdout.strip()


def _make_sample_repo(tmp_path: Path) -> Path:
    repo = tmp_path / "sample_repo"
    repo.mkdir()
    _git(repo, "init")
    _git(repo, "config", "user.name", "Lena Maintainer")
    _git(repo, "config", "user.email", "lena@example.com")

    # Clean file (no scars, no reverts, no pins)
    (repo / "utils.py").write_text("def add(a, b):\n    return a + b\n", encoding="utf-8")
    # Scarred file with defensive comment
    (repo / "pool.py").write_text(
        "# DO NOT REMOVE: prevents socket exhaustion under burst load\nPOOL_SIZE = 8\n",
        encoding="utf-8",
    )
    # File that will have a commit & revert
    (repo / "retry.py").write_text("MAX_RETRIES = 3\n", encoding="utf-8")
    _git(repo, "add", ".")
    _git(repo, "commit", "-m", "feat: initial client modules")

    # Raise MAX_RETRIES then revert it
    (repo / "retry.py").write_text("MAX_RETRIES = 6\n", encoding="utf-8")
    _git(repo, "add", "retry.py")
    _git(repo, "commit", "-m", "perf: raise MAX_RETRIES to 6 (#77)")
    bad_sha = _git(repo, "rev-parse", "HEAD")

    (repo / "retry.py").write_text("MAX_RETRIES = 3\n", encoding="utf-8")
    _git(repo, "add", "retry.py")
    _git(
        repo,
        "commit",
        "-m",
        'Revert "perf: raise MAX_RETRIES to 6 (#77)"',
        "-m",
        f"This reverts commit {bad_sha}.\nRaising MAX_RETRIES caused mobile battery regression (#90).",
    )

    # Add .codewhy.yaml pin rule
    (repo / ".codewhy.yaml").write_text(
        "rules:\n"
        "  - id: keep-auth-check\n"
        "    paths: [\"auth.py\"]\n"
        "    severity: stop\n"
        "    reason: \"Never bypass token signature validation (incident #12)\"\n"
        "    owner: \"@security\"\n"
        "    keywords: [\"token\", \"bypass\"]\n",
        encoding="utf-8",
    )
    (repo / "auth.py").write_text("def verify(token):\n    return bool(token)\n", encoding="utf-8")
    _git(repo, "add", ".codewhy.yaml", "auth.py")
    _git(repo, "commit", "-m", "chore: add auth guard and .codewhy.yaml")
    return repo


def test_check_before_edit_zero_noise_and_verdicts(tmp_path: Path) -> None:
    repo = _make_sample_repo(tmp_path)

    # Clean file -> strictly CLEAR with zero findings (Zero-Noise guarantee)
    clean = check_before_edit(repo, files=["utils.py"])
    assert clean["verdict"] == "CLEAR"
    assert clean["findings"] == []

    # Reverted file -> STOP with verbatim revert evidence & real human owner
    reverted = check_before_edit(repo, files=["a/retry.py"])
    assert reverted["verdict"] == "STOP"
    assert len(reverted["findings"]) == 1
    assert reverted["findings"][0]["reverts"]
    assert "MAX_RETRIES" in reverted["findings"][0]["reverts"][0]["quote"]
    assert reverted["who_to_ask"][0]["author"] == "Lena Maintainer"

    # Defensive comment file -> WARN
    scarred = check_before_edit(repo, files=["pool.py"])
    assert scarred["verdict"] == "WARN"
    assert scarred["findings"][0]["defensive_comments"]

    # Pinned file -> STOP via .codewhy.yaml
    pinned = check_before_edit(repo, files=["auth.py"])
    assert pinned["verdict"] == "STOP"
    assert pinned["findings"][0]["pins"][0]["id"] == "keep-auth-check"


def test_check_if_tried_and_line_why_and_onboard(tmp_path: Path) -> None:
    repo = _make_sample_repo(tmp_path)

    tried_rev = check_if_tried(repo, "raise MAX_RETRIES to 6")
    assert tried_rev["verdict"] == "PREVIOUSLY_REVERTED"
    assert tried_rev["reverted_matches"]

    tried_pin = check_if_tried(repo, "bypass token validation")
    assert tried_pin["verdict"] == "GOVERNED_BY_PIN"
    assert tried_pin["pinned_matches"][0]["id"] == "keep-auth-check"

    tried_none = check_if_tried(repo, "quantum blockchain toaster")
    assert tried_none["verdict"] == "NO_PRIOR_RECORD"

    why = line_why(repo, "retry.py", 1, 1)
    assert why["history"]
    assert "Revert" in why["history"][0]["subject"]

    # Path traversal rejected
    escaped = line_why(repo, "../../../etc/passwd", 1, 1)
    assert escaped["history"] == []
    assert "escapes" in escaped.get("error", "")

    brief = build_onboard_brief(repo)
    assert brief["repo"] == "sample_repo"
    assert brief["reverts_count"] == 1
    assert brief["pinned_rules_count"] == 1
    assert brief["top_maintainers"][0]["author"] == "Lena Maintainer"


def test_local_mcp_server_protocol_and_tools(tmp_path: Path) -> None:
    repo = _make_sample_repo(tmp_path)

    init = handle_jsonrpc(repo, {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-03-26"}})
    assert init is not None
    assert init["result"]["serverInfo"]["name"] == "codewhy-local"

    tools_resp = handle_jsonrpc(repo, {"jsonrpc": "2.0", "id": 2, "method": "tools/list"})
    assert tools_resp is not None
    names = {t["name"] for t in tools_resp["result"]["tools"]}
    assert names == {"check_before_edit", "check_if_tried", "line_why", "repo_onboard"}

    call = handle_jsonrpc(
        repo,
        {
            "jsonrpc": "2.0",
            "id": 3,
            "method": "tools/call",
            "params": {"name": "check_before_edit", "arguments": {"files": ["retry.py"]}},
        },
    )
    assert call is not None
    assert call["result"]["isError"] is False
    parsed = json.loads(call["result"]["content"][0]["text"])
    assert parsed["verdict"] == "STOP"


def test_cli_hook_pre_edit_silent_on_clear_and_warns_on_stop(tmp_path: Path, monkeypatch) -> None:
    repo = _make_sample_repo(tmp_path)

    # Clean file -> completely silent stdout & exit 0
    out_clean = io.StringIO()
    monkeypatch.setattr(sys, "stdin", io.StringIO(json.dumps({"tool_input": {"file_path": "utils.py"}})))
    monkeypatch.setattr(sys, "stdout", out_clean)
    assert cli_main(["hook-pre-edit", "--repo", str(repo)]) == 0
    assert out_clean.getvalue() == ""

    # Reverted file -> emits systemMessage JSON (or exit 2 with --block)
    out_stop = io.StringIO()
    monkeypatch.setattr(sys, "stdin", io.StringIO(json.dumps({"tool_input": {"file_path": "retry.py"}})))
    monkeypatch.setattr(sys, "stdout", out_stop)
    assert cli_main(["hook-pre-edit", "--repo", str(repo)]) == 0
    msg = json.loads(out_stop.getvalue())
    assert "STOP" in msg["systemMessage"]

    err_block = io.StringIO()
    monkeypatch.setattr(sys, "stdin", io.StringIO(json.dumps({"tool_input": {"file_path": "retry.py"}})))
    monkeypatch.setattr(sys, "stderr", err_block)
    assert cli_main(["hook-pre-edit", "--repo", str(repo), "--block"]) == 2
    assert "STOP" in err_block.getvalue()
