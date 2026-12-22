"""Parser and matcher for `.codewhy.yaml` permanent team guardrail rules.

Uses only the Python standard library (with optional PyYAML when installed)
so the local CLI/MCP package works with zero third-party dependencies.
"""
from __future__ import annotations

from dataclasses import dataclass, field
import fnmatch
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class PinRule:
    id: str
    paths: tuple[str, ...]
    severity: str  # "stop" | "warn"
    reason: str
    owner: str = ""
    source: str = ""
    keywords: tuple[str, ...] = field(default_factory=tuple)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "paths": list(self.paths),
            "severity": self.severity,
            "reason": self.reason,
            "owner": self.owner,
            "source": self.source,
            "keywords": list(self.keywords),
        }


def normalize_rel_path(raw: str) -> str:
    cleaned = str(raw or "").strip().replace("\\", "/")
    for prefix in ("a/", "b/", "./"):
        if cleaned.startswith(prefix):
            cleaned = cleaned[len(prefix):]
    return cleaned.lstrip("/")


def _strip_quotes(val: str) -> str:
    s = val.strip()
    if len(s) >= 2 and s[0] == s[-1] and s[0] in ("'", '"'):
        return s[1:-1]
    return s


def _parse_inline_list(raw: str) -> list[str]:
    inner = raw.strip()
    if inner.startswith("[") and inner.endswith("]"):
        inner = inner[1:-1]
    items: list[str] = []
    for part in inner.split(","):
        cleaned = _strip_quotes(part.strip())
        if cleaned:
            items.append(cleaned)
    return items


def _parse_minimal_yaml_rules(text: str) -> list[dict[str, Any]]:
    """Stdlib-only fallback parser for simple `.codewhy.yaml` `rules:` lists."""
    rules: list[dict[str, Any]] = []
    current: dict[str, Any] | None = None
    in_rules = False
    active_list_key: str | None = None

    for raw_line in text.splitlines():
        line = raw_line.split("#", 1)[0].rstrip()
        if not line.strip():
            continue
        stripped = line.strip()
        if stripped == "rules:":
            in_rules = True
            active_list_key = None
            continue
        if not in_rules:
            continue

        if stripped.startswith("- "):
            if current is not None:
                rules.append(current)
            current = {}
            active_list_key = None
            rest = stripped[2:].strip()
            if ":" in rest:
                k, v = rest.split(":", 1)
                key = k.strip()
                val = v.strip()
                if val.startswith("["):
                    current[key] = _parse_inline_list(val)
                elif val:
                    current[key] = _strip_quotes(val)
                else:
                    current[key] = []
                    active_list_key = key
            continue

        if current is None:
            continue

        if stripped.startswith("-") and active_list_key:
            item = _strip_quotes(stripped[1:].strip())
            if item:
                current.setdefault(active_list_key, []).append(item)
            continue

        if ":" in stripped:
            k, v = stripped.split(":", 1)
            key = k.strip()
            val = v.strip()
            if val.startswith("["):
                current[key] = _parse_inline_list(val)
                active_list_key = None
            elif val:
                current[key] = _strip_quotes(val)
                active_list_key = None
            else:
                current[key] = []
                active_list_key = key

    if current is not None:
        rules.append(current)
    return rules


def load_pin_rules(repo_root: Path) -> list[PinRule]:
    """Load permanent guardrail rules from `.codewhy.yaml` or `.codewhy.yml`."""
    candidates = [repo_root / ".codewhy.yaml", repo_root / ".codewhy.yml"]
    config_file = next((p for p in candidates if p.is_file()), None)
    if config_file is None:
        return []

    try:
        raw_text = config_file.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return []

    raw_rules: list[dict[str, Any]] = []
    try:
        import yaml  # type: ignore

        loaded = yaml.safe_load(raw_text)
        if isinstance(loaded, dict) and isinstance(loaded.get("rules"), list):
            raw_rules = [r for r in loaded["rules"] if isinstance(r, dict)]
    except Exception:  # noqa: BLE001
        raw_rules = _parse_minimal_yaml_rules(raw_text)

    parsed: list[PinRule] = []
    for idx, item in enumerate(raw_rules, start=1):
        reason = str(item.get("reason") or "").strip()
        if not reason:
            continue
        raw_paths = item.get("paths") or item.get("files") or []
        if isinstance(raw_paths, str):
            raw_paths = [raw_paths]
        paths = tuple(normalize_rel_path(p) for p in raw_paths if str(p).strip())
        raw_kw = item.get("keywords") or []
        if isinstance(raw_kw, str):
            raw_kw = [raw_kw]
        keywords = tuple(str(k).strip().lower() for k in raw_kw if str(k).strip())
        sev = str(item.get("severity") or "warn").strip().lower()
        if sev not in ("stop", "warn"):
            sev = "warn"
        parsed.append(
            PinRule(
                id=str(item.get("id") or f"pin-{idx}").strip(),
                paths=paths,
                severity=sev,
                reason=reason,
                owner=str(item.get("owner") or "").strip(),
                source=str(item.get("source") or "").strip(),
                keywords=keywords,
            )
        )
    return parsed


def match_pin_rules(rules: list[PinRule], rel_path: str) -> list[PinRule]:
    """Return all PinRules matching a normalized repo-relative file path."""
    target = normalize_rel_path(rel_path)
    if not target:
        return []
    matched: list[PinRule] = []
    for rule in rules:
        for pat in rule.paths:
            if (
                pat == target
                or target.endswith(f"/{pat}")
                or fnmatch.fnmatch(target, pat)
                or fnmatch.fnmatch(Path(target).name, pat)
            ):
                matched.append(rule)
                break
    return matched
