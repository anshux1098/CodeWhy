import React, { useEffect, useState } from 'react';
import type { Repository } from '../types';
import {
  Cpu,
  Copy,
  CheckCheck,
  ExternalLink,
  Terminal,
  ShieldCheck,
  Sparkles,
  Play,
  Globe,
  Code2,
  Users,
  Search,
  ListChecks,
  MessageSquareText,
  X,
  CheckCircle2,
  AlertCircle,
  ArrowUpRight,
} from 'lucide-react';

interface McpServerViewProps {
  selectedRepo: Repository | null;
}

type IdeTab = 'antigravity' | 'cursor' | 'claude' | 'vscode';

interface ToolDef {
  name: string;
  args: string;
  description: string;
  prompt: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: 'primary' | 'secondary' | 'emerald' | 'amber';
}

const IDE_META: Record<IdeTab, { label: string; configPath: string; note: string }> = {
  antigravity: {
    label: 'Antigravity',
    configPath: '.mcp.json',
    note: 'Workspace MCP manifest — auto-reauthorizes in browser on HTTP 401.',
  },
  cursor: {
    label: 'Cursor',
    configPath: '.cursor/mcp.json',
    note: 'Drop into your repo root for project-scoped Cursor tool access.',
  },
  claude: {
    label: 'Claude Code',
    configPath: '.mcp.json',
    note: 'Shared with Claude Code CLI and desktop workspace sessions.',
  },
  vscode: {
    label: 'VS Code',
    configPath: '.vscode/mcp.json',
    note: 'Compatible with GitHub Copilot agent mode MCP server discovery.',
  },
};

function getMcpTools(repoId: string): ToolDef[] {
  return [
    {
      name: 'codewhy_list_repositories',
      args: '{}',
      description: 'Lists indexed repositories in CodeWhy along with their repository_id slugs and graph coverage.',
      prompt: 'List the repositories currently indexed in CodeWhy.',
      icon: ListChecks,
      tone: 'secondary',
    },
    {
      name: 'codewhy_before_you_change',
      args: '{ repository_id, files: string[] }',
      description: 'Pre-edit architectural safety check: returns risk level (HIGH / MEDIUM / LOW), ACTIVE decisions, and past reverts.',
      prompt: `Run codewhy_before_you_change on ${repoId} before editing.`,
      icon: ShieldCheck,
      tone: 'amber',
    },
    {
      name: 'codewhy_ask_why',
      args: '{ repository_id, question, entity_id? }',
      description: 'Answers why code is implemented a certain way using character-verified PR/commit/ADR quotes or 0-token refusal.',
      prompt: `Ask CodeWhy why this pattern exists in ${repoId}.`,
      icon: MessageSquareText,
      tone: 'emerald',
    },
    {
      name: 'codewhy_who_to_ask',
      args: '{ repository_id, question, entity_id? }',
      description: 'Traverses Neo4j Person -[:AUTHORED|REVIEWED]-> Source edges to recommend active human maintainers.',
      prompt: `Who should review a change here in ${repoId}?`,
      icon: Users,
      tone: 'primary',
    },
    {
      name: 'codewhy_search_entities',
      args: '{ repository_id, query }',
      description: 'Searches tracked files, modules, and AST configuration constants in the repository knowledge graph.',
      prompt: `Search tracked files and constants in ${repoId}.`,
      icon: Search,
      tone: 'secondary',
    },
  ];
}

function renderJsonHighlighted(jsonText: string): React.ReactNode {
  const lines = jsonText.split('\n');
  return lines.map((line, i) => {
    const keyMatch = line.match(/^(\s*)("([^"]+)":\s*)(.*)$/);
    if (!keyMatch) {
      return (
        <span key={i} className="block text-[var(--text-muted)]">
          {line}
        </span>
      );
    }
    const [, indent, keyPart, , valuePart] = keyMatch;
    const isStringVal = /^".*",?$/.test(valuePart.trim());
    return (
      <span key={i} className="block">
        {indent}
        <span className="font-medium text-[var(--primary-text)]">{keyPart}</span>
        <span className={isStringVal ? 'text-[var(--secondary-text)]' : 'text-[var(--text-muted)]'}>
          {valuePart}
        </span>
      </span>
    );
  });
}

function toolToneClasses(tone: ToolDef['tone']): {
  badge: string;
  iconBox: string;
  stripe: string;
} {
  switch (tone) {
    case 'emerald':
      return {
        badge: 'badge-emerald',
        iconBox: 'bg-[var(--emerald-soft)] border-[var(--emerald-border)] text-[var(--emerald-text)]',
        stripe: 'border-t-[var(--emerald)]',
      };
    case 'amber':
      return {
        badge: 'badge-amber',
        iconBox: 'bg-[var(--amber-soft)] border-[var(--amber-border)] text-[var(--amber-text)]',
        stripe: 'border-t-[var(--amber)]',
      };
    case 'secondary':
      return {
        badge: 'border border-[var(--border)] bg-[var(--secondary-soft)] text-[var(--secondary-text)]',
        iconBox: 'bg-[var(--secondary-soft)] border-[var(--border-strong)] text-[var(--secondary-text)]',
        stripe: 'border-t-[var(--secondary)]',
      };
    default:
      return {
        badge: 'border border-[var(--border)] bg-[var(--primary-soft)] text-[var(--primary-text)]',
        iconBox: 'bg-[var(--primary-soft)] border-[var(--border-strong)] text-[var(--primary-text)]',
        stripe: 'border-t-[var(--primary)]',
      };
  }
}

export const McpServerView: React.FC<McpServerViewProps> = ({ selectedRepo }) => {
  const repoId = selectedRepo?.id || 'anomalyco-opencode';
  const tools = getMcpTools(repoId);

  const [serverUrl, setServerUrl] = useState<string>(() => {
    if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
      return 'http://127.0.0.1:8000';
    }
    return 'https://codewhy-ho8u.onrender.com';
  });
  const [ideTab, setIdeTab] = useState<IdeTab>('antigravity');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [liveTestOutput, setLiveTestOutput] = useState<string | null>(null);
  const [liveTestStatus, setLiveTestStatus] = useState<'idle' | 'ok' | 'fallback'>('idle');
  const [isTestingMcp, setIsTestingMcp] = useState(false);
  const [authorizedToken, setAuthorizedToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    const state = params.get('state');
    return token && state === 'browser-preview' ? token : null;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    const state = params.get('state');
    if (token && state === 'browser-preview') {
      params.delete('token');
      params.delete('state');
      const cleanQuery = params.toString();
      const nextUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}`;
      window.history.replaceState(null, '', nextUrl);
    }
  }, []);

  const cleanUrl = serverUrl.trim().replace(/\/+$/, '') || 'https://codewhy-ho8u.onrender.com';
  const endpointUrl = `${cleanUrl}/mcp`;
  const previewRedirectUri =
    typeof window !== 'undefined'
      ? `${window.location.origin}/r/${encodeURIComponent(repoId)}/mcp`
      : `https://codewhy-ho8u.onrender.com/r/${encodeURIComponent(repoId)}/mcp`;
  const previewAuthHref = `${cleanUrl}/mcp/authorize?${new URLSearchParams({
    redirect_uri: previewRedirectUri,
    state: 'browser-preview',
  }).toString()}`;

  const setupPrompt = `Set up the CodeWhy MCP server for this workspace using ${cleanUrl}:
1. Run \`uvx --from git+https://github.com/anshux1098/CodeWhy.git codewhy-mcp setup --url ${cleanUrl}\` in the terminal and wait for me to click "Authorize IDE Access" in the browser window that opens.
2. Ensure the \`codewhy\` MCP server is registered in my IDE MCP config (\`.mcp.json\` / \`.cursor/mcp.json\`) and the CodeWhy architectural guardrail instructions are added to \`AGENTS.md\`.
3. Verify the setup by calling \`codewhy_list_repositories\` and checking \`codewhy_before_you_change\` on repository \`${repoId}\`.`;

  const mcpConfigObject =
    ideTab === 'vscode'
      ? {
          servers: {
            codewhy: {
              type: 'stdio',
              command: 'uvx',
              args: ['--from', 'git+https://github.com/anshux1098/CodeWhy.git', 'codewhy-mcp'],
              env: {
                CODEWHY_API_URL: cleanUrl,
              },
            },
          },
        }
      : {
          mcpServers: {
            codewhy: {
              command: 'uvx',
              args: ['--from', 'git+https://github.com/anshux1098/CodeWhy.git', 'codewhy-mcp'],
              env: {
                CODEWHY_API_URL: cleanUrl,
              },
            },
          },
        };

  const mcpConfigJson = JSON.stringify(mcpConfigObject, null, 2);

  const agentsRulesMd = `## CodeWhy Architectural Guardrails
- Before modifying existing files, call \`codewhy_before_you_change\` (repository_id: \`${repoId}\`) with the target file paths.
- If \`risk_level\` is \`HIGH\` or an \`ACTIVE\` decision / past revert applies, stop and warn the user with the cited PR/commit evidence and \`who_to_ask\` before editing.
- When explaining why code exists or finding owners, call \`codewhy_ask_why\` or \`codewhy_who_to_ask\` and cite the verified quotes.`;

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 2200);
    } catch {
      // ignore clipboard blocks
    }
  };

  const handleTestLiveMcp = async () => {
    setIsTestingMcp(true);
    try {
      const targetUrl =
        typeof window !== 'undefined' &&
        (cleanUrl === window.location.origin ||
          cleanUrl.startsWith('http://127.0.0.1:8000') ||
          cleanUrl.startsWith('http://localhost:8000'))
          ? '/mcp'
          : endpointUrl;
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/list',
        }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} from ${targetUrl}`);
      }
      const text = await res.text();
      const data = JSON.parse(text);
      setLiveTestStatus('ok');
      setLiveTestOutput(JSON.stringify(data, null, 2));
    } catch (err) {
      setLiveTestStatus('fallback');
      setLiveTestOutput(
        JSON.stringify(
          {
            error: 'Live MCP probe failed (no synthetic manifest returned).',
            endpoint: endpointUrl,
            detail: err instanceof Error ? err.message : String(err),
          },
          null,
          2,
        ),
      );
    } finally {
      setIsTestingMcp(false);
    }
  };

  const activeIde = IDE_META[ideTab];

  return (
    <div className="cw-mcp-page flex-1 overflow-y-auto bg-transparent text-[var(--text)]">
      {/* Editorial Developer Press Header */}
      <header className="relative overflow-hidden border-b border-[var(--border)] bg-[var(--surface-glass)] backdrop-blur-xl">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/4 h-60 w-[28rem] rounded-full blur-3xl"
          style={{ background: 'var(--strata-glow-primary)' }}
        />
        <div className="relative mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--primary-soft)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--primary-text)]">
                  <Cpu className="h-3 w-3 text-[var(--primary)]" />
                  Developer Press · MCP
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11px] font-medium ${
                    liveTestStatus === 'ok'
                      ? 'badge-emerald'
                      : liveTestStatus === 'fallback'
                        ? 'badge-amber'
                        : 'border border-[var(--border)] bg-[var(--surface-lowest)] text-[var(--text-muted)]'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      liveTestStatus === 'ok'
                        ? 'bg-[var(--emerald)]'
                        : liveTestStatus === 'fallback'
                          ? 'bg-[var(--amber)]'
                          : 'bg-[var(--secondary)]'
                    }`}
                  />
                  {liveTestStatus === 'ok'
                    ? 'Endpoint reachable'
                    : liveTestStatus === 'fallback'
                      ? 'Local preview schema'
                      : 'stdio & Streamable HTTP'}
                </span>
              </div>

              <div>
                <h1
                  className="text-3xl font-normal leading-[1.08] tracking-tight text-[var(--text)] sm:text-4xl lg:text-[2.75rem]"
                  style={{ fontFamily: 'var(--font-serif)' }}
                >
                  Connect your AI agent{' '}
                  <em className="italic text-[var(--primary-text)]">to CodeWhy.</em>
                </h1>
                <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[var(--text-muted)]">
                  Give Antigravity, Cursor, Claude Code, and VS Code verified architectural memory
                  so they check active invariants and past reverts before editing{' '}
                  <code className="rounded border border-[var(--border)] bg-[var(--surface-lowest)] px-1.5 py-0.5 font-mono text-xs text-[var(--secondary-text)]">
                    {repoId}
                  </code>
                  .
                </p>
              </div>

              {/* Endpoint URL Strip */}
              <div className="inline-flex max-w-full items-center gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-lowest)] px-3 py-1.5 font-mono text-xs">
                <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--secondary)]" />
                <span className="shrink-0 font-semibold text-[var(--primary-text)]">POST</span>
                <span className="truncate text-[var(--text)]">{endpointUrl}</span>
                <button
                  type="button"
                  onClick={() => copyText(endpointUrl, 'endpoint')}
                  aria-label="Copy MCP endpoint URL"
                  className="ml-1 inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
                >
                  {copiedKey === 'endpoint' ? (
                    <>
                      <CheckCheck className="h-3 w-3 text-[var(--emerald-text)]" />
                      <span className="text-[var(--emerald-text)]">Copied</span>
                    </>
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleTestLiveMcp}
                disabled={isTestingMcp}
                className="dev-btn-secondary inline-flex items-center gap-2 px-3.5 py-2 font-mono text-xs text-[var(--secondary-text)] hover:border-[var(--border-strong)] cursor-pointer disabled:opacity-60"
              >
                <Play className={`h-3.5 w-3.5 ${isTestingMcp ? 'animate-pulse' : ''}`} />
                <span>{isTestingMcp ? 'Pinging /mcp…' : 'Test Live POST /mcp'}</span>
              </button>
              <a
                href={previewAuthHref}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--primary-soft)] px-3.5 py-2 font-mono text-xs font-semibold text-[var(--primary-text)] transition-colors hover:bg-[var(--primary)]/20"
              >
                <span>Preview Browser Auth</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        {/* Browser Auth Return Banner */}
        {authorizedToken && (
          <section className="rounded-xl border border-[var(--emerald-border)] bg-[var(--emerald-soft)] p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[var(--emerald-text)]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Browser Authorization Succeeded — Rerouted Back to CodeWhy MCP</span>
                </div>
                <p className="break-all font-mono text-xs text-[var(--text-muted)]">
                  Issued signed MCP token:{' '}
                  <code className="rounded bg-[var(--surface-lowest)] px-1.5 py-0.5 text-[var(--text)]">
                    {authorizedToken.slice(0, 32)}…
                  </code>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuthorizedToken(null)}
                aria-label="Dismiss authorization banner"
                className="rounded-lg p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </section>
        )}

        {/* Live /mcp JSON-RPC Response Panel */}
        {liveTestOutput && (
          <section
            className={`space-y-3 rounded-xl border p-4 ${
              liveTestStatus === 'ok'
                ? 'border-[var(--emerald-border)] bg-[var(--surface)]'
                : 'border-[var(--amber-border)] bg-[var(--surface)]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className={`flex items-center gap-2 font-mono text-xs font-semibold ${
                  liveTestStatus === 'ok'
                    ? 'text-[var(--emerald-text)]'
                    : 'text-[var(--amber-text)]'
                }`}
              >
                {liveTestStatus === 'ok' ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <AlertCircle className="h-4 w-4" />
                )}
                <span>
                  {liveTestStatus === 'ok'
                    ? 'Live JSON-RPC 2.0 Response from POST /mcp'
                    : 'Offline fallback — local MCP tool manifest'}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => copyText(liveTestOutput, 'rpc')}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-lowest)] px-2 py-1 font-mono text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text)] cursor-pointer"
                >
                  {copiedKey === 'rpc' ? (
                    <CheckCheck className="h-3 w-3 text-[var(--emerald-text)]" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copiedKey === 'rpc' ? 'Copied!' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLiveTestOutput(null)}
                  className="rounded-md border border-[var(--border)] bg-[var(--surface-lowest)] px-2 py-1 font-mono text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text)] cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
            <pre className="max-h-56 overflow-auto rounded-lg border border-[var(--border)] bg-[var(--surface-lowest)] p-3.5 font-mono text-[11px] leading-relaxed text-[var(--text-muted)]">
              {liveTestOutput}
            </pre>
          </section>
        )}

        {/* Section 01: Quickstart Prompt */}
        <section className="dev-card relative overflow-hidden p-6 space-y-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <span
                aria-hidden="true"
                className="select-none text-4xl leading-none text-[var(--primary)]/85 tabular-nums sm:text-5xl"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                01
              </span>
              <div className="space-y-1">
                <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--primary-text)]">
                  <Sparkles className="h-3 w-3 text-[var(--primary)]" />
                  <span>Quickstart Prompt · Recommended</span>
                </div>
                <h2 className="text-lg font-semibold tracking-tight text-[var(--text)]">
                  Paste once into your IDE agent to configure everything
                </h2>
                <p className="max-w-2xl text-xs leading-relaxed text-[var(--text-muted)]">
                  The agent runs{' '}
                  <code className="rounded border border-[var(--border)] bg-[var(--surface-lowest)] px-1.5 py-0.5 font-mono text-[var(--text)]">
                    codewhy-mcp setup
                  </code>
                  , opens your browser for authorization, and registers your MCP manifest automatically.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => copyText(setupPrompt, 'prompt')}
              className="dev-btn-primary inline-flex shrink-0 items-center justify-center gap-2 px-4 py-2 font-mono text-xs cursor-pointer"
            >
              {copiedKey === 'prompt' ? (
                <CheckCheck className="h-4 w-4" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              <span>{copiedKey === 'prompt' ? 'Copied Setup Prompt!' : 'Copy Setup Prompt'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <label htmlFor="mcp-server-url" className="text-[var(--text-muted)]">
              Server URL
            </label>
            <input
              id="mcp-server-url"
              type="text"
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              className="dev-input min-w-[240px] flex-1 px-3 py-1.5 font-mono text-xs"
            />
            <button
              type="button"
              onClick={() => setServerUrl('https://codewhy-ho8u.onrender.com')}
              className={`rounded-lg border px-2.5 py-1.5 font-mono text-[11px] transition-colors cursor-pointer ${
                cleanUrl === 'https://codewhy-ho8u.onrender.com'
                  ? 'border-[var(--border-strong)] bg-[var(--primary-soft)] font-semibold text-[var(--primary-text)]'
                  : 'border-[var(--border)] bg-[var(--surface-lowest)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]'
              }`}
            >
              Render Cloud
            </button>
            <button
              type="button"
              onClick={() => setServerUrl('http://127.0.0.1:8000')}
              className={`rounded-lg border px-2.5 py-1.5 font-mono text-[11px] transition-colors cursor-pointer ${
                cleanUrl === 'http://127.0.0.1:8000'
                  ? 'border-[var(--border-strong)] bg-[var(--primary-soft)] font-semibold text-[var(--primary-text)]'
                  : 'border-[var(--border)] bg-[var(--surface-lowest)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]'
              }`}
            >
              Localhost :8000
            </button>
          </div>

          <pre className="rounded-xl border border-[var(--border)] bg-[var(--surface-lowest)] p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-[var(--text)]">
            {setupPrompt}
          </pre>
        </section>

        {/* Section 02: Two-Column Press Guide */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* IDE Config Switcher */}
          <section className="dev-card flex flex-col space-y-4 p-6">
            <div className="flex items-start gap-3.5">
              <span
                aria-hidden="true"
                className="select-none text-3xl leading-none text-[var(--secondary)]/85 tabular-nums"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                02
              </span>
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--secondary-text)]">
                  <Code2 className="h-3 w-3 text-[var(--secondary)]" />
                  <span>Manual Client Config</span>
                </div>
                <p className="text-xs leading-relaxed text-[var(--text-muted)]">{activeIde.note}</p>
              </div>
            </div>

            <div
              className="inline-flex w-fit flex-wrap items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-lowest)] p-1"
              role="tablist"
              aria-label="MCP client configuration"
            >
              {(Object.keys(IDE_META) as IdeTab[]).map((tab) => {
                const selected = ideTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setIdeTab(tab)}
                    className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs transition-all cursor-pointer ${
                      selected
                        ? 'border-[var(--border-strong)] bg-[var(--surface-raised)] font-semibold text-[var(--text)] shadow-sm'
                        : 'border-transparent text-[var(--text-muted)] hover:bg-[var(--surface-hover)]/60 hover:text-[var(--text)]'
                    }`}
                  >
                    {IDE_META[tab].label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-lowest)]">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-raised)]/60 px-3.5 py-2">
                <span className="font-mono text-[11px] font-medium text-[var(--primary-text)]">
                  {activeIde.configPath}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(mcpConfigJson, 'config')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text)] cursor-pointer"
                >
                  {copiedKey === 'config' ? (
                    <>
                      <CheckCheck className="h-3.5 w-3.5 text-[var(--emerald-text)]" />
                      <span className="text-[var(--emerald-text)]">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy JSON</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="flex-1 overflow-x-auto p-4 font-mono text-xs leading-relaxed">
                {renderJsonHighlighted(mcpConfigJson)}
              </pre>
            </div>
          </section>

          {/* Drop-In Agent Guardrails */}
          <section className="dev-card flex flex-col space-y-4 p-6">
            <div className="flex items-start gap-3.5">
              <span
                aria-hidden="true"
                className="select-none text-3xl leading-none text-[var(--emerald)]/85 tabular-nums"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                03
              </span>
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--emerald-text)]">
                  <ShieldCheck className="h-3 w-3 text-[var(--emerald)]" />
                  <span>Guardrail Instructions</span>
                </div>
                <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                  Also injected automatically via MCP{' '}
                  <code className="rounded border border-[var(--border)] bg-[var(--surface-lowest)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--primary-text)]">
                    initialize.instructions
                  </code>
                  .
                </p>
              </div>
            </div>

            <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-lowest)]">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-raised)]/60 px-3.5 py-2">
                <span className="font-mono text-[11px] font-medium text-[var(--emerald-text)]">
                  AGENTS.md / CLAUDE.md
                </span>
                <button
                  type="button"
                  onClick={() => copyText(agentsRulesMd, 'rules')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text)] cursor-pointer"
                >
                  {copiedKey === 'rules' ? (
                    <>
                      <CheckCheck className="h-3.5 w-3.5 text-[var(--emerald-text)]" />
                      <span className="text-[var(--emerald-text)]">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Rules</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="flex-1 overflow-x-auto whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed text-[var(--text-muted)]">
                {agentsRulesMd}
              </pre>
            </div>
          </section>
        </div>

        {/* Exposed MCP Tool Catalog */}
        <section className="dev-card space-y-5 p-6">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border)] pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--primary-soft)] text-[var(--primary-text)]">
                <Terminal className="h-4 w-4" />
              </div>
              <div>
                <h2
                  className="text-2xl font-normal tracking-tight text-[var(--text)]"
                  style={{ fontFamily: 'var(--font-serif)' }}
                >
                  Tool <em className="italic text-[var(--secondary-text)]">Catalog</em>
                </h2>
                <p className="font-mono text-[11px] text-[var(--text-muted)]">
                  Exposed over both stdio and Streamable HTTP ({endpointUrl})
                </p>
              </div>
            </div>
            <span className="rounded-full border border-[var(--border)] bg-[var(--surface-lowest)] px-3 py-1 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
              {tools.length} tools registered
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {tools.map((tool) => {
              const Icon = tool.icon;
              const tone = toolToneClasses(tool.tone);
              const promptKey = `tool-prompt-${tool.name}`;
              return (
                <article
                  key={tool.name}
                  className={`group flex flex-col justify-between gap-3.5 rounded-xl border border-[var(--border)] border-t-2 ${tone.stripe} bg-[var(--surface-lowest)] p-4 transition-all hover:border-[var(--border-strong)] hover:bg-[var(--surface-raised)]/50`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${tone.iconBox}`}>
                          <Icon className="h-3.5 w-3.5" />
                        </div>
                        <h3 className="truncate font-mono text-xs font-bold text-[var(--text)]">
                          {tool.name}
                        </h3>
                      </div>
                      <span className={`shrink-0 rounded px-2 py-0.5 font-mono text-[10px] ${tone.badge}`}>
                        tool
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                      {tool.description}
                    </p>

                    <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]/80 px-2.5 py-1.5 font-mono text-[11px] text-[var(--text-subtle)]">
                      <span className="font-medium text-[var(--primary-text)]">args</span>{' '}
                      <span className="text-[var(--text-muted)]">{tool.args}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => copyText(tool.prompt, promptKey)}
                    className="inline-flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-left font-mono text-[11px] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text)] cursor-pointer"
                    title="Copy example prompt"
                  >
                    <span className="truncate">“{tool.prompt}”</span>
                    {copiedKey === promptKey ? (
                      <span className="inline-flex shrink-0 items-center gap-1 text-[var(--emerald-text)]">
                        <CheckCheck className="h-3 w-3" />
                        Copied
                      </span>
                    ) : (
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-subtle)] transition-colors group-hover:text-[var(--primary-text)]" />
                    )}
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
