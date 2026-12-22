<div align="center">

# CodeWhy

### **Excavate the *why* behind every line.**
*Zero-noise git scar-tissue guardrails, MCP decision memory, and architectural archeology for developers and AI coding agents.*

[![Python 3.11+](https://img.shields.io/badge/Python-3.11+-E09F5A?style=flat-square&logo=python&logoColor=07080B)](https://www.python.org/)
[![MCP](https://img.shields.io/badge/MCP-stdio%20%26%20HTTP-3AD1C5?style=flat-square)](MCP_SETUP.md)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-1A6E69?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React 19](https://img.shields.io/badge/React-19-151619?style=flat-square&logo=react&logoColor=3AD1C5)](https://react.dev/)
[![Tests](https://img.shields.io/badge/Tests-1159%20Backend%20%7C%2052%20Frontend-2ea043?style=flat-square)](#verification)
[![License: MIT](https://img.shields.io/badge/License-MIT-C84630?style=flat-square)](LICENSE)

[Quick Start](#-30-second-quick-start-zero-infra) • [MCP & Hooks](#-mcp-server--pre-edit-hooks) • [Pin Rules](#-permanent-team-rules-codewhyyaml) • [Web Workbench](#-web-workbench--graph-engine) • [Architecture](#-architecture) • [Docs](docs/)

</div>

---

`git blame` tells you **what** changed and **when**. **CodeWhy** tells you—and your AI coding agent—**why** it exists, **whether it was already tried and reverted**, and **who to ask** *before* you edit a single line.

```text
$ codewhy check --files scripts/rebuild_graph.py

CodeWhy STOP (1/1 file(s) flagged):

  [STOP] scripts/rebuild_graph.py
    • [REVERT d5881623bf] Revert "feat: give every PR-touched path a file entity"
    • [HOTSPOT] 6 bug-fix commits out of 20 recent commits — touch carefully.

  Who to ask: Anshuman Singh (17 commits), geetanjalityagi (3 commits)

$ codewhy check --files LICENSE
CLEAR (1 file(s) checked — zero scar tissue found).
```

### Why Developers Use CodeWhy
- **Zero-Noise Guardrails** — Stays completely silent (`CLEAR`) when a file has no reverts, pins, or defensive scars. Speaks up only with **verbatim quotes**.
- **Stops Agent Amnesia Loops** — Plugs into **Cursor, Claude Code, Antigravity, and VS Code** via MCP and `PreToolUse` hooks so AI agents don't re-introduce reverted patches.
- **Works in 5 Seconds Offline** — Local CLI & MCP run on 100% Python stdlib directly over `git` (no Neo4j, no cloud server, no LLM required).
- **Principled Refusal Engine** — When backed by the full GraphRAG API, every claim is substring-verified against original PRs/commits—or refused honestly with zero hallucination.

---

## ⚡ 30-Second Quick Start (Zero Infra)

```bash
git clone https://github.com/anshux1098/CodeWhy.git && cd CodeWhy
pip install -e .
```

Run directly inside **any local git repository**:

```bash
# 1. Scan local git scar tissue (reverts, bug-fix hotspots, defensive comments, owners)
codewhy init

# 2. Get a 30-second grounded onboarding brief for a new repo
codewhy onboard

# 3. Check staged changes before committing (exit 2 on STOP)
codewhy check --staged

# 4. Ask if an approach was already tried or reverted
codewhy tried "retry backoff"

# 5. Trace why specific lines exist (verbatim `git log -L`)
codewhy why backend/app/services/answer.py 1 40
```

---

## 🔌 MCP Server & Pre-Edit Hooks

### Slim Local MCP Server (Zero Server, `< 40ms` Cold Start)
Add to `.mcp.json` (Claude Code / Antigravity), `.cursor/mcp.json` (Cursor), or `.vscode/mcp.json`:

```json
{
  "mcpServers": {
    "codewhy-local": {
      "command": "codewhy",
      "args": ["mcp", "--repo", "."]
    }
  }
}
```

| MCP Tool | Purpose | Output |
| :--- | :--- | :--- |
| `check_before_edit` | Pre-edit guardrail for target files or diff | `CLEAR` / `WARN` / `STOP` + verbatim reverts, `.codewhy.yaml` pins, scars & owners |
| `check_if_tried` | Search past attempts & rollbacks | `PREVIOUSLY_REVERTED` / `GOVERNED_BY_PIN` / `PRIOR_HISTORY_FOUND` / `NO_PRIOR_RECORD` |
| `line_why` | Line-range provenance via `git log -L` | Verbatim commit messages, authors & dates |
| `repo_onboard` | Instant new-repo orientation | Architecture directories, hotspots, recent reverts, active maintainers |

### Automatic `PreToolUse` Hook (Claude Code / Cursor)
Intercept AI edits **before** files are written—silent on `CLEAR`, warns or blocks (`--block`) on `STOP`:

```bash
codewhy hook-pre-edit --repo . --block
```

*(For remote/hosted HTTP MCP setup with the full GraphRAG backend, see [MCP_SETUP.md](MCP_SETUP.md).)*

---

## 📌 Permanent Team Rules (`.codewhy.yaml`)

Capture tribal knowledge from incidents or Slack threads that never made it into commit messages:

```yaml
rules:
  - id: keep-retry-cap
    paths: ["retry.py", "netclient/config.py"]
    severity: stop # stop | warn
    reason: "MAX_RETRIES must stay <= 3; raising to 6 caused mobile battery regression (PR #90)."
    owner: "@lena"
    keywords: ["MAX_RETRIES", "retry"]
```

---

## 🖥️ Web Workbench & Graph Engine

CodeWhy also ships a full-stack **React 19 + FastAPI + Neo4j/SQLite** workbench featuring dual **Obsidian Strata** (dark) and **Archival Paper** (light) themes, a global **`⌘K` Command Palette**, interactive **Knowledge Graph**, **Decision Lineage Drawer**, **Before You Change File Brief**, **Telemetry Console**, and **MCP Docs**.

```bash
# Backend (instant fixture demo on `acme-netclient`, or set DATA_SOURCE=graph for Neo4j/SQLite)
DATA_SOURCE=fixture uvicorn app.main:app --app-dir backend --port 8000

# Frontend
pnpm --dir frontend install && pnpm --dir frontend dev
```

Open `http://localhost:5173/` (press **`⌘K`** to jump anywhere, or click the theme toggle to switch between **Obsidian Strata** and **Archival Paper**).

---

## 🏗️ Architecture

```mermaid
flowchart LR
    Git["Local Git Repo\n+ .codewhy.yaml"] --> Local["codewhy CLI & Slim MCP\n(Zero-LLM, Stdlib Only)"]
    Local --> IDE["Cursor / Claude Code / VS Code\n(MCP + PreToolUse Hook)"]

    Git --> Full["Full Pipeline\n(GitHub GraphQL + AST + Quote Verifier)"]
    Full --> Graph[("Neo4j / SQLite\nKnowledge Graph")]
    Graph --> API["FastAPI 4-Gate Engine\n(G1–G4 Refusal + Citations)"]
    API --> UI["React 19 Workbench\n(Obsidian Strata / Archival Paper)"]
```

---

## ✅ Verification

```bash
# Backend (1159 collected tests)
pytest backend/tests/unit

# Frontend (52 tests + typecheck + OpenAPI contract drift + build)
pnpm --dir frontend check
```

---

<details>
<summary><strong>Deep Dive: Full-Stack Ingestion Pipeline, Scope & Technical Honesty</strong></summary>

### Ingestion & Inspection CLI (`urllib3/urllib3` Test Bed)
```bash
# Ingest a configured target repo into the local SQLite cache
python scripts/ingest.py --targets targets/urllib3__urllib3.json

# Inspect cached objects, decisions, and quotes
python -m app.stores.inspect_cache data/ingest.sqlite3

# Extract decisions & rebuild the knowledge graph
python scripts/extract.py --repo urllib3/urllib3
python scripts/rebuild_graph.py --repo urllib3/urllib3
```

### Retrieval Scope & Contract Honesty
- **Fixture repository ID**: `acme-netclient` (served when `DATA_SOURCE=fixture` with `fixture: true` on every response).
- **4-Gate Retrieval**: Resolves a single entity (`G1`), fetches 1-hop `GOVERNS` decisions (`G2`), requires verified verbatim quotes (`G3`), and enforces cosine similarity threshold (`G4`). The core `G2` retrieval query does **not** traverse `SUPERSEDES` or `REVERTS` edges directly; live multi-hop Supersession is not implemented inside `G2` graph traversal (supersession state is computed during graph build and displayed on decision records).
- Additional architecture, design, and planning docs live under [`docs/`](docs/) and [`DEMO_SCRIPT.md`](DEMO_SCRIPT.md).

</details>

<details>
<summary><strong>Project Structure</strong></summary>

```text
CodeWhy/
├── backend/
│   ├── app/
│   │   ├── local/              # Zero-infra CLI, scanner, .codewhy.yaml pins, slim MCP
│   │   ├── api/                # FastAPI routes (health, repositories, decisions, ingest, extract, addons, mcp)
│   │   ├── services/           # 4-gate ask pipeline, quote_check, coverage, linking, who_to_ask, mcp_handler
│   │   │   └── ingest/         # GitHub GraphQL client, git_probe, auto_targets, pipeline
│   │   ├── stores/             # Neo4j & InMemoryGraphStore, SqliteCache, inspect_cache
│   │   ├── fixtures/           # Deterministic fixture data source (`acme-netclient`)
│   │   └── providers/          # LLM, embeddings, reranker, NLI
│   └── tests/
│       ├── unit/               # Unit & contract tests
│       └── integration/        # Integration tests
├── frontend/                   # React 19 + TypeScript + Tailwind v4 + React Flow workbench
├── scripts/                    # ingest.py, extract.py, rebuild_graph.py, probe_targets.py, probe_history.py, sample_repos.py, export_contract.py
├── contract/                   # OpenAPI & schema contract snapshots
├── targets/                    # Repository target manifests (urllib3, opencode, click, alembic)
└── docs/                       # Architecture & design records
```

</details>

---

## License

Released under the **MIT License** — see [LICENSE](LICENSE) for details.
