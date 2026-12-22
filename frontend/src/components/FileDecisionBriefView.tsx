import React, { useEffect, useRef, useState } from 'react';
import type { DecisionListItem, Entity, Repository } from '../types';
import {
  fetchLineBlame,
  fetchRepositoryCypherSummary,
  fetchRepositoryDecisionHistory,
  runFeatureImpactAdvisor,
  runPreflightCheck,
  searchRepositoryEntities,
  type BlameLineItem,
  type FeatureImpactAdvisorResponse,
  type LineBlameResponse,
  type PreflightResponse,
  type RepositoryCypherSummaryResponse,
} from '../services/api';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Code2,
  Copy,
  ExternalLink,
  FileCode2,
  Flame,
  GitBranch,
  History,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';

interface FileDecisionBriefViewProps {
  selectedRepo: Repository | null;
}

const EMPTY_DECISIONS: DecisionListItem[] = [];

function stripFilePrefix(value: string): string {
  return value.trim().replace(/^(?:file:)+/i, '');
}

function normalizeFileEntityId(value: string): string {
  const clean = stripFilePrefix(value);
  return clean ? `file:${clean}` : '';
}

function formatRelationList(value: unknown): string {
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean)
      .join(', ');
  }
  return typeof value === 'string' ? value.trim() : '';
}

function entityFromHotspot(file: string, decisionCount: number): Entity {
  const cleanPath = stripFilePrefix(file);
  return {
    id: normalizeFileEntityId(cleanPath),
    type: 'File',
    label: cleanPath,
    path: cleanPath,
    decision_count: decisionCount,
  };
}

function byDateAscending(a: DecisionListItem, b: DecisionListItem): number {
  if (!a.date || !b.date) {
    return a.date ? -1 : b.date ? 1 : a.id.localeCompare(b.id);
  }
  return Date.parse(a.date) - Date.parse(b.date) || a.id.localeCompare(b.id);
}

function byDateDescending(a: DecisionListItem, b: DecisionListItem): number {
  if (!a.date || !b.date) {
    return a.date ? -1 : b.date ? 1 : a.id.localeCompare(b.id);
  }
  return Date.parse(b.date) - Date.parse(a.date) || a.id.localeCompare(b.id);
}

function isExplicitRevert(decision: DecisionListItem): boolean {
  return /revert|rollback|roll back|rolled back|undo/i.test(
    `${decision.rule ?? ''} ${decision.summary}`,
  );
}

function deriveReadingOrder(decisions: DecisionListItem[]): DecisionListItem[] {
  const byId = new Map(decisions.map((decision) => [decision.id, decision]));
  const remaining = new Set(byId.keys());
  const ordered: DecisionListItem[] = [];

  while (remaining.size > 0) {
    const ready = [...remaining]
      .map((id) => byId.get(id))
      .filter((decision): decision is DecisionListItem =>
        Boolean(
          decision &&
            !decision.supersedes.some((priorId) => remaining.has(priorId)),
        ),
      )
      .sort(byDateAscending);
    const next = ready[0] ?? [...remaining]
      .map((id) => byId.get(id))
      .filter((decision): decision is DecisionListItem => Boolean(decision))
      .sort(byDateAscending)[0];

    if (!next) break;
    ordered.push(next);
    remaining.delete(next.id);
  }

  return ordered;
}

function riskBadgeClass(level: string): string {
  if (level === 'HIGH') return 'badge-rose';
  if (level === 'MEDIUM') return 'badge-amber';
  if (level === 'LOW') return 'badge-emerald';
  return 'badge-slate';
}

function decisionCardClasses(state: DecisionListItem['state']): {
  badge: string;
  stripe: string;
} {
  if (state === 'ACTIVE') {
    return {
      badge: 'status-badge-active',
      stripe: 'border-l-[var(--emerald)]',
    };
  }
  if (state === 'REJECTED') {
    return {
      badge: 'status-badge-rejected',
      stripe: 'border-l-[var(--rose)]',
    };
  }
  if (state === 'SUPERSEDED') {
    return {
      badge: 'status-badge-superseded',
      stripe: 'border-l-[var(--slate)]',
    };
  }
  return {
    badge: 'status-badge-unresolved',
    stripe: 'border-l-[var(--amber)]',
  };
}

function DecisionItem({
  decision,
  note,
}: {
  decision: DecisionListItem;
  note?: string;
}) {
  const styles = decisionCardClasses(decision.state);
  return (
    <article
      className={`rounded-xl border border-[var(--border)] border-l-2 ${styles.stripe} bg-[var(--surface)] p-4 transition-all hover:border-[var(--border-strong)] hover:bg-[var(--surface-raised)]/80`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold ${styles.badge}`}>
              {decision.state}
            </span>
            <span className="rounded border border-[var(--border)] bg-[var(--surface-lowest)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
              {decision.id}
            </span>
            <span className="font-mono text-[11px] text-[var(--secondary-text)]">
              {decision.date ? new Date(decision.date).toLocaleDateString() : 'date unknown'}
            </span>
          </div>
          <p className="text-sm leading-relaxed text-[var(--text)]">{decision.summary}</p>
          {note && (
            <p className="font-mono text-xs text-[var(--text-subtle)]">{note}</p>
          )}
          {decision.supersedes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-[var(--text-muted)]">
              <span>Supersedes:</span>
              {decision.supersedes.map((priorId) => (
                <span
                  key={priorId}
                  className="rounded border border-[var(--border)] bg-[var(--surface-lowest)] px-1.5 py-0.5 text-[var(--primary-text)]"
                >
                  {priorId}
                </span>
              ))}
            </div>
          )}
        </div>
        {decision.source_url && (
          <a
            href={decision.source_url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open source for ${decision.id}`}
            className="shrink-0 rounded-lg border border-transparent p-1.5 text-[var(--primary-text)] transition-colors hover:border-[var(--border)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </article>
  );
}

function DecisionSection({
  title,
  description,
  icon: Icon,
  decisions,
  emptyMessage,
  renderNote,
}: {
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  decisions: DecisionListItem[];
  emptyMessage: string;
  renderNote?: (decision: DecisionListItem) => string | undefined;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-lowest)] text-[var(--primary-text)]">
            <Icon className="h-3.5 w-3.5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[var(--text)]">{title}</h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">{description}</p>
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface-lowest)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
          {decisions.length}
        </span>
      </div>
      {decisions.length > 0 ? (
        <div className="space-y-2.5">
          {decisions.map((decision) => (
            <DecisionItem
              key={decision.id}
              decision={decision}
              note={renderNote?.(decision)}
            />
          ))}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)]/50 px-4 py-3 text-xs text-[var(--text-subtle)]">
          {emptyMessage}
        </p>
      )}
    </section>
  );
}

function BriefSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading repository decision history">
      <div className="flex items-center gap-2 font-mono text-xs text-[var(--text-muted)]">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--primary)]" />
        <span>Loading repository decision history…</span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton-shimmer h-20 rounded-xl border border-[var(--border)]" />
        ))}
      </div>
      {[0, 1].map((i) => (
        <div key={i} className="skeleton-shimmer h-24 rounded-xl border border-[var(--border)]" />
      ))}
    </div>
  );
}

export function FileDecisionBriefView({ selectedRepo }: FileDecisionBriefViewProps) {
  const repoId = selectedRepo?.id ?? '';
  const [query, setQuery] = useState('');
  const [entities, setEntities] = useState<Entity[]>([]);
  const [searchedQuery, setSearchedQuery] = useState('');
  const [selectedEntity, setSelectedEntity] = useState<Entity | null>(null);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState<number>(-1);
  const [searchingQuery, setSearchingQuery] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [history, setHistory] = useState<DecisionListItem[] | null>(null);
  const [historyCount, setHistoryCount] = useState(0);
  const [historyReload, setHistoryReload] = useState(0);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [preflightData, setPreflightData] = useState<PreflightResponse | null>(null);
  const [diffText, setDiffText] = useState('');
  const [isRunningPreflight, setIsRunningPreflight] = useState(false);
  const [blameData, setBlameData] = useState<LineBlameResponse | null>(null);
  const [selectedBlameLine, setSelectedBlameLine] = useState<BlameLineItem | null>(null);
  const [isLoadingBlame, setIsLoadingBlame] = useState(false);
  const [repoSummary, setRepoSummary] = useState<RepositoryCypherSummaryResponse | null>(null);
  const [impactMode, setImpactMode] = useState<'add' | 'remove'>('add');
  const [impactFeature, setImpactFeature] = useState('');
  const [impactResult, setImpactResult] = useState<FeatureImpactAdvisorResponse | null>(null);
  const [isRunningImpact, setIsRunningImpact] = useState(false);
  const [showCypherQuery, setShowCypherQuery] = useState(false);
  const [copiedGuardrails, setCopiedGuardrails] = useState(false);
  const searchSeqRef = useRef(0);

  const selectEntity = (entity: Entity) => {
    if (selectedEntity?.id === entity.id) return;
    setSelectedEntity(entity);
    setHistory(null);
    setHistoryCount(0);
    setIsLoadingHistory(true);
    setHistoryError(null);
    setActiveSuggestionIdx(-1);
  };

  useEffect(() => {
    setSelectedEntity(null);
    setHistory(null);
    setHistoryCount(0);
    setHistoryError(null);
    setIsLoadingHistory(false);
    setPreflightData(null);
    setBlameData(null);
    setSelectedBlameLine(null);
    setRepoSummary(null);
    setImpactResult(null);
    if (!repoId) return;
    let cancelled = false;
    runPreflightCheck(repoId)
      .then((res) => {
        if (!cancelled) setPreflightData(res);
      })
      .catch(() => {
        // ignore if endpoint unavailable in mock unit test
      });
    fetchRepositoryCypherSummary(repoId)
      .then((res) => {
        if (!cancelled) setRepoSummary(res);
      })
      .catch(() => {
        // ignore if endpoint unavailable in mock unit test
      });
    return () => {
      cancelled = true;
    };
  }, [repoId]);

  const handleRunImpactAdvisor = async (customMode?: 'add' | 'remove', customFeature?: string) => {
    if (!repoId || isRunningImpact) return;
    const m = customMode ?? impactMode;
    const feat = (customFeature ?? impactFeature).trim()
      || preflightData?.hotspots[0]?.file
      || 'retry';
    setImpactMode(m);
    setImpactFeature(feat);
    setIsRunningImpact(true);
    try {
      const res = await runFeatureImpactAdvisor(repoId, m, feat);
      setImpactResult(res);
    } catch {
      // ignore
    } finally {
      setIsRunningImpact(false);
    }
  };

  useEffect(() => {
    const targetPath = stripFilePrefix(selectedEntity?.path || selectedEntity?.label || '');
    if (!repoId || !targetPath) {
      setBlameData(null);
      setSelectedBlameLine(null);
      return;
    }
    let cancelled = false;
    setIsLoadingBlame(true);
    fetchLineBlame(repoId, targetPath)
      .then((res) => {
        if (!cancelled) {
          setBlameData(res);
          setSelectedBlameLine(res.selected_line ?? res.lines[0] ?? null);
        }
      })
      .catch(() => {
        if (!cancelled) setBlameData(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingBlame(false);
      });
    return () => {
      cancelled = true;
    };
  }, [repoId, selectedEntity?.id, selectedEntity?.path, selectedEntity?.label]);

  const handleRunDiffPreflight = async (customDiff?: string) => {
    if (!repoId) return;
    const d = customDiff ?? diffText;
    setIsRunningPreflight(true);
    try {
      const targetFiles = selectedEntity?.path ? [stripFilePrefix(selectedEntity.path)] : [];
      const res = await runPreflightCheck(repoId, d, targetFiles);
      setPreflightData(res);
    } catch {
      // ignore
    } finally {
      setIsRunningPreflight(false);
    }
  };

  useEffect(() => {
    const searchTerm = query.trim();
    const seq = searchSeqRef.current + 1;
    searchSeqRef.current = seq;

    if (!repoId || !searchTerm) {
      setEntities([]);
      setSearchedQuery('');
      setSearchingQuery('');
      setSearchError(null);
      setActiveSuggestionIdx(-1);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchingQuery(searchTerm);
      try {
        const response = await searchRepositoryEntities(repoId, searchTerm);
        if (!cancelled && seq === searchSeqRef.current) {
          setEntities(response.entities.filter((entity) => entity.type === 'File'));
          setSearchError(null);
          setSearchedQuery(searchTerm);
          setActiveSuggestionIdx(-1);
        }
      } catch (error) {
        if (!cancelled && seq === searchSeqRef.current) {
          setEntities([]);
          setSearchError(error instanceof Error ? error.message : 'File search failed');
          setSearchedQuery(searchTerm);
        }
      } finally {
        if (!cancelled && seq === searchSeqRef.current) {
          setSearchingQuery((current) => current === searchTerm ? '' : current);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, repoId]);

  useEffect(() => {
    if (!repoId || !selectedEntity?.id) return;

    let cancelled = false;

    fetchRepositoryDecisionHistory(repoId)
      .then((response) => {
        if (!cancelled) {
          setHistory(response.items);
          setHistoryCount(response.total);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setHistoryError(
            error instanceof Error ? error.message : 'Failed to load decision history',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingHistory(false);
      });

    return () => {
      cancelled = true;
    };
  }, [repoId, selectedEntity?.id, historyReload]);

  const allDecisions = history ?? EMPTY_DECISIONS;
  const selectedEntityKey = selectedEntity
    ? normalizeFileEntityId(selectedEntity.id || selectedEntity.path || selectedEntity.label)
    : '';
  const selectedPathKey = selectedEntity
    ? stripFilePrefix(selectedEntity.path || selectedEntity.label || selectedEntity.id)
    : '';
  const linkedDecisions = selectedEntity
    ? allDecisions.filter((decision) =>
        decision.entities.some((entityRef) => {
          const refKey = normalizeFileEntityId(entityRef);
          const refPath = stripFilePrefix(entityRef);
          return (
            entityRef === selectedEntity.id ||
            (selectedEntityKey && refKey === selectedEntityKey) ||
            (selectedPathKey && refPath === selectedPathKey)
          );
        }),
      )
    : [];
  const governingDecisions = linkedDecisions
    .filter((decision) => decision.state === 'ACTIVE')
    .sort(byDateDescending);
  const rejectedDecisions = linkedDecisions
    .filter((decision) => decision.state === 'REJECTED')
    .sort(byDateDescending);
  const revertedDecisions = linkedDecisions
    .filter((decision) => isExplicitRevert(decision))
    .sort(byDateDescending);
  const recentActiveDecisions = [...allDecisions]
    .filter((decision) => decision.state === 'ACTIVE')
    .sort(byDateDescending)
    .slice(0, 4);
  const readingOrder = deriveReadingOrder(linkedDecisions);
  const linkedDecisionIds = new Set(linkedDecisions.map((decision) => decision.id));

  const modificationRisk: 'HIGH' | 'MEDIUM' | 'LOW' =
    revertedDecisions.length > 0 || governingDecisions.length >= 3
      ? 'HIGH'
      : governingDecisions.length >= 1
        ? 'MEDIUM'
        : 'LOW';

  const handleCopyGuardrails = async () => {
    if (!selectedEntity) return;
    const lines = [
      `# CodeWhy Architectural Guardrails: ${stripFilePrefix(selectedEntity.path || selectedEntity.label)}`,
      `Repository: ${selectedRepo?.full_name ?? selectedRepo?.name ?? repoId}`,
      `Modification Risk: ${modificationRisk} (${governingDecisions.length} active, ${revertedDecisions.length} reverted)`,
      '',
      '## Active Invariants (Do Not Violate)',
      ...(governingDecisions.length > 0
        ? governingDecisions.map((d) => `- [${d.id}] ${d.summary}${d.source_url ? ` (${d.source_url})` : ''}`)
        : ['- None recorded yet.']),
      '',
      '## Historical Reverts / Traps',
      ...(revertedDecisions.length > 0
        ? revertedDecisions.map((d) => `- [${d.id}] ${d.summary}${d.source_url ? ` (${d.source_url})` : ''}`)
        : ['- None recorded.']),
    ];
    try {
      await navigator.clipboard?.writeText(lines.join('\n'));
      setCopiedGuardrails(true);
      window.setTimeout(() => setCopiedGuardrails(false), 2000);
    } catch {
      // ignore clipboard denial in headless browsers
    }
  };

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (entities.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveSuggestionIdx((prev) => (prev + 1) % entities.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveSuggestionIdx((prev) => (prev <= 0 ? entities.length - 1 : prev - 1));
    } else if (event.key === 'Enter' && activeSuggestionIdx >= 0) {
      event.preventDefault();
      const target = entities[activeSuggestionIdx];
      if (target) selectEntity(target);
    } else if (event.key === 'Escape') {
      setActiveSuggestionIdx(-1);
    }
  };

  return (
    <div className="cw-file-page h-[calc(100vh-4rem)] w-full overflow-y-auto bg-transparent text-[var(--text)]">
      {/* Sticky Field Manual Header */}
      <header className="sticky top-0 z-10 border-b border-[var(--border)] bg-[var(--surface-glass)] px-4 py-3.5 backdrop-blur-xl sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--primary-soft)] text-[var(--primary-text)]">
              <FileCode2 className="h-4 w-4" />
            </div>
            <div>
              <h1
                className="text-xl font-normal leading-tight tracking-tight text-[var(--text)] sm:text-2xl"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                Before You Change <em className="italic text-[var(--primary-text)]">This File</em>
              </h1>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Field Manual · {selectedRepo?.full_name ?? selectedRepo?.name ?? repoId}
              </p>
            </div>
          </div>

          {selectedEntity && history && (
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold ${riskBadgeClass(modificationRisk)}`}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Risk: {modificationRisk}
              </span>
              <button
                type="button"
                onClick={handleCopyGuardrails}
                className="dev-btn-secondary inline-flex items-center gap-1.5 px-3 py-1 font-mono text-[11px] cursor-pointer"
              >
                {copiedGuardrails ? (
                  <Check className="h-3.5 w-3.5 text-[var(--emerald-text)]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[var(--primary-text)]" />
                )}
                <span>{copiedGuardrails ? 'Copied Guardrails' : 'Copy AI Guardrails'}</span>
              </button>
              <span className="rounded-full border border-[var(--border)] bg-[var(--surface-lowest)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                {linkedDecisions.length} linked
              </span>
            </div>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
        {/* File Search / Autocomplete Picker */}
        <section className="dev-card space-y-3.5 p-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text)]">Find a file</h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Search tracked repository files to inspect governing decisions, past reverts, and line-level blame.
              </p>
            </div>
            {preflightData?.hotspots && preflightData.hotspots.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-subtle)]">
                  Hotspots:
                </span>
                {preflightData.hotspots.slice(0, 3).map((h) => {
                  const cleanFile = stripFilePrefix(h.file);
                  return (
                    <button
                      key={h.file}
                      type="button"
                      onClick={() =>
                        selectEntity(
                          entityFromHotspot(
                            h.file,
                            h.active_count + h.reverted_or_superseded_count,
                          ),
                        )
                      }
                      className="max-w-[180px] truncate rounded-full border border-[var(--border)] bg-[var(--surface-lowest)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--primary-text)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] cursor-pointer"
                      title={cleanFile}
                    >
                      {cleanFile.split('/').pop() || cleanFile}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--primary)]" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search files by name"
              aria-label="Search files by name"
              className="dev-input w-full py-2.5 pl-10 pr-4 font-mono text-sm"
            />
          </div>

          {searchingQuery === query.trim() && query.trim() && (
            <p className="flex items-center gap-2 font-mono text-xs text-[var(--text-muted)]" role="status">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--primary)]" />
              Searching files…
            </p>
          )}
          {searchedQuery === query.trim() && searchError && (
            <p
              className="rounded-xl border border-[var(--rose-border)] bg-[var(--rose-soft)] p-3 font-mono text-xs text-[var(--rose-text)]"
              role="alert"
            >
              {searchError}
            </p>
          )}
          {searchedQuery === query.trim() && query.trim() && !searchError && entities.length === 0 && (
            <p className="font-mono text-xs text-[var(--text-subtle)]">No matching files found.</p>
          )}
          {searchedQuery === query.trim() && entities.length > 0 && (
            <ul
              role="listbox"
              aria-label="Matching repository files"
              className="max-h-64 space-y-1 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface-lowest)] p-1.5 shadow-lg"
            >
              {entities.map((entity, idx) => {
                const isSelected = selectedEntity?.id === entity.id;
                const isFocused = idx === activeSuggestionIdx;
                return (
                  <li key={entity.id} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onClick={() => selectEntity(entity)}
                      className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-[var(--border-strong)] bg-[var(--surface-raised)] text-[var(--text)]'
                          : isFocused
                            ? 'border-[var(--border-strong)] bg-[var(--surface-hover)] text-[var(--text)]'
                            : 'border-transparent text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]'
                      }`}
                    >
                      <FileCode2
                        className={`h-4 w-4 shrink-0 ${
                          isSelected ? 'text-[var(--primary)]' : 'text-[var(--secondary)]'
                        }`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-mono text-xs font-medium text-[var(--text)]">
                          {stripFilePrefix(entity.path || entity.label)}
                        </span>
                        <span className="block truncate font-mono text-[10px] text-[var(--text-subtle)]">
                          {normalizeFileEntityId(entity.id)}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                        {entity.decision_count ?? 0} linked
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Selected File Brief */}
        {selectedEntity && (
          <div className="space-y-6">
            {/* Editorial Specimen Banner */}
            <section className="dev-card relative overflow-hidden p-6 space-y-5">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-20 -top-20 h-48 w-80 rounded-full blur-3xl"
                style={{ background: 'var(--strata-glow-primary)' }}
              />
              <div className="relative flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--primary-text)]">
                    Selected File Dossier
                  </p>
                  <h2
                    className="break-all text-3xl font-normal leading-tight tracking-tight text-[var(--text)] sm:text-4xl"
                    style={{ fontFamily: 'var(--font-serif)' }}
                  >
                    {stripFilePrefix(selectedEntity.path || selectedEntity.label)}
                  </h2>
                  <p className="break-all font-mono text-[11px] text-[var(--text-subtle)]">
                    {normalizeFileEntityId(selectedEntity.id)}
                  </p>
                </div>
                {history && (
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-semibold ${riskBadgeClass(modificationRisk)}`}
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Modification Risk: {modificationRisk}
                  </span>
                )}
              </div>

              {history && (
                <div className="relative grid grid-cols-2 gap-3 pt-1 sm:grid-cols-4">
                  <div className="rounded-xl border border-[var(--border)] border-t-2 border-t-[var(--emerald)] bg-[var(--surface-lowest)] p-3.5">
                    <span className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-subtle)]">
                      Active
                    </span>
                    <span
                      className="mt-1 block text-3xl leading-none text-[var(--emerald-text)] tabular-nums"
                      style={{ fontFamily: 'var(--font-serif)' }}
                    >
                      {governingDecisions.length}
                    </span>
                  </div>
                  <div className="rounded-xl border border-[var(--border)] border-t-2 border-t-[var(--amber)] bg-[var(--surface-lowest)] p-3.5">
                    <span className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-subtle)]">
                      Reverts
                    </span>
                    <span
                      className="mt-1 block text-3xl leading-none text-[var(--amber-text)] tabular-nums"
                      style={{ fontFamily: 'var(--font-serif)' }}
                    >
                      {revertedDecisions.length}
                    </span>
                  </div>
                  <div className="rounded-xl border border-[var(--border)] border-t-2 border-t-[var(--rose)] bg-[var(--surface-lowest)] p-3.5">
                    <span className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-subtle)]">
                      Rejected
                    </span>
                    <span
                      className="mt-1 block text-3xl leading-none text-[var(--rose-text)] tabular-nums"
                      style={{ fontFamily: 'var(--font-serif)' }}
                    >
                      {rejectedDecisions.length}
                    </span>
                  </div>
                  <div className="rounded-xl border border-[var(--border)] border-t-2 border-t-[var(--primary)] bg-[var(--surface-lowest)] p-3.5">
                    <span className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-subtle)]">
                      Total Linked
                    </span>
                    <span
                      className="mt-1 block text-3xl leading-none text-[var(--text)] tabular-nums"
                      style={{ fontFamily: 'var(--font-serif)' }}
                    >
                      {linkedDecisions.length}
                    </span>
                  </div>
                </div>
              )}
            </section>

            {/* Line-Level "Why Blame" Margin-Ruled Excerpts */}
            {blameData && blameData.lines.length > 0 && (
              <section className="dev-card space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                  <div>
                    <h3 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.12em] text-[var(--primary-text)]">
                      <Code2 className="h-4 w-4 text-[var(--primary)]" />
                      Line-Level “Why Blame” Inspector — {blameData.path}
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      Click any decision-governed line to inspect its commit → PR → Decision &amp; revert lineage.
                    </p>
                  </div>
                  <span className="rounded-full border border-[var(--border-strong)] bg-[var(--primary-soft)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--primary-text)] tabular-nums">
                    {blameData.governed_decisions_count} governing decision(s)
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="max-h-72 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface-lowest)] font-mono text-xs divide-y divide-[var(--border-subtle)] lg:col-span-7">
                    {blameData.lines.map((ln) => {
                      const isSel = selectedBlameLine?.line_number === ln.line_number;
                      const state = ln.decision?.state || '';
                      return (
                        <button
                          key={ln.line_number}
                          type="button"
                          onClick={() => setSelectedBlameLine(ln)}
                          className={`flex w-full items-center gap-2.5 border-l-2 px-3 py-1.5 text-left transition-colors cursor-pointer ${
                            isSel
                              ? 'border-l-[var(--primary)] bg-[var(--primary-soft)] text-[var(--text)]'
                              : ln.governed
                                ? 'border-l-[var(--emerald)]/60 text-[var(--text-muted)] hover:bg-[var(--surface-hover)]'
                                : 'border-l-transparent text-[var(--text-subtle)]/80 hover:bg-[var(--surface)]'
                          }`}
                        >
                          <span className="w-7 shrink-0 text-right text-[10px] text-[var(--text-subtle)] tabular-nums">
                            {ln.line_number}
                          </span>
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              !ln.governed
                                ? 'bg-transparent'
                                : state === 'ACTIVE'
                                  ? 'bg-[var(--emerald)]'
                                  : 'bg-[var(--primary)]'
                            }`}
                          />
                          <span className="w-16 shrink-0 truncate text-[10px] text-[var(--secondary-text)]">
                            {ln.sha || 'HEAD'}
                          </span>
                          <span className="flex-1 truncate">{ln.code || ' '}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface-lowest)] p-4 text-xs lg:col-span-5">
                    {isLoadingBlame ? (
                      <div className="space-y-2.5">
                        <div className="skeleton-shimmer h-4 w-1/2 rounded" />
                        <div className="skeleton-shimmer h-12 rounded" />
                        <div className="skeleton-shimmer h-10 rounded" />
                      </div>
                    ) : selectedBlameLine?.decision ? (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-[var(--primary-text)]">
                            Line {selectedBlameLine.line_number} · @{selectedBlameLine.author}
                          </span>
                          <span
                            className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold ${decisionCardClasses(selectedBlameLine.decision.state as DecisionListItem['state']).badge}`}
                          >
                            {selectedBlameLine.decision.state}
                          </span>
                        </div>
                        <p className="text-sm font-semibold leading-snug text-[var(--text)]">
                          {selectedBlameLine.decision.summary}
                        </p>
                        {selectedBlameLine.decision.rule && (
                          <p className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5 font-mono text-[11px] text-[var(--text-muted)]">
                            Rule: {selectedBlameLine.decision.rule}
                          </p>
                        )}
                        {selectedBlameLine.decision.quote && (
                          <blockquote
                            className="border-l-2 border-[var(--primary)] pl-3 text-base italic leading-snug text-[var(--text-muted)]"
                            style={{ fontFamily: 'var(--font-serif)' }}
                          >
                            “{selectedBlameLine.decision.quote}”
                          </blockquote>
                        )}
                        <div className="flex flex-wrap gap-2 pt-1 font-mono text-[10px] text-[var(--text-subtle)]">
                          <span>ID: {selectedBlameLine.decision.id}</span>
                          {formatRelationList(selectedBlameLine.decision.supersedes) && (
                            <span>
                              · Supersedes: {formatRelationList(selectedBlameLine.decision.supersedes)}
                            </span>
                          )}
                          {formatRelationList(selectedBlameLine.decision.superseded_by) && (
                            <span className="text-[var(--rose-text)]">
                              · Superseded by: {formatRelationList(selectedBlameLine.decision.superseded_by)}
                            </span>
                          )}
                        </div>
                      </>
                    ) : (
                      <p className="font-mono text-xs leading-relaxed text-[var(--text-subtle)]">
                        Select a highlighted line to inspect its governing decision and verbatim PR quote.
                      </p>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* Linking Precision Notice */}
            <div className="flex items-start gap-3 rounded-xl border border-[var(--border-strong)] bg-[var(--primary-soft)] p-3.5 text-xs leading-relaxed text-[var(--text-muted)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
              <p>
                A file-level view can include unrelated repository decisions. Only a decision whose{' '}
                <code className="rounded border border-[var(--border)] bg-[var(--surface-lowest)] px-1.5 py-0.5 font-mono text-[var(--primary-text)]">
                  entities
                </code>{' '}
                list explicitly contains this file is treated as supported for it; recent repository
                decisions without that link are labeled as unlinked.
              </p>
            </div>

            {isLoadingHistory && <BriefSkeleton />}

            {historyError && (
              <div
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--rose-border)] bg-[var(--rose-soft)] p-4 text-xs text-[var(--rose-text)]"
                role="alert"
              >
                <p className="font-mono">{historyError}</p>
                <button
                  type="button"
                  onClick={() => {
                    setHistoryError(null);
                    setIsLoadingHistory(true);
                    setHistoryReload((reload) => reload + 1);
                  }}
                  className="rounded-lg border border-[var(--rose-border)] bg-[var(--surface)] px-3 py-1.5 font-mono text-xs font-semibold text-[var(--rose-text)] transition-colors hover:bg-[var(--surface-hover)] cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {history && (
              <div className="space-y-7">
                <DecisionSection
                  title="Supported governing decisions"
                  description="Active decisions explicitly linked to this file by the API response."
                  icon={ShieldCheck}
                  decisions={governingDecisions}
                  emptyMessage="No active decision is explicitly linked to this file."
                />
                <DecisionSection
                  title="Reverted / rollback decisions"
                  description="Linked decisions whose rule or summary explicitly identifies a revert or rollback."
                  icon={RotateCcw}
                  decisions={revertedDecisions}
                  emptyMessage="No linked decision explicitly identifies a revert or rollback."
                />
                <DecisionSection
                  title="Rejected decisions"
                  description="Rejected decisions explicitly linked to this file."
                  icon={XCircle}
                  decisions={rejectedDecisions}
                  emptyMessage="No rejected decision is explicitly linked to this file."
                />
                <DecisionSection
                  title="Recent active decisions"
                  description="The four most recent active decisions in the repository; unlinked items are not file-level evidence."
                  icon={History}
                  decisions={recentActiveDecisions}
                  emptyMessage="No active decisions are available in repository history."
                  renderNote={(decision) =>
                    linkedDecisionIds.has(decision.id)
                      ? 'Explicitly linked to this file.'
                      : 'Repository decision; no direct link to this file.'
                  }
                />
                <DecisionSection
                  title="Suggested reading order"
                  description="Linked history ordered oldest-first, respecting explicit supersedes relationships where available."
                  icon={GitBranch}
                  decisions={readingOrder}
                  emptyMessage="No decision history is explicitly linked to this file."
                  renderNote={(decision) => {
                    const index = readingOrder.findIndex((item) => item.id === decision.id);
                    return `Read ${index + 1} of ${readingOrder.length}`;
                  }}
                />
                <p className="flex items-center gap-2 border-t border-[var(--border)] pt-3.5 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                  <Check className="h-3.5 w-3.5 text-[var(--emerald-text)]" />
                  Reading order is derived from {linkedDecisions.length} explicitly linked decisions
                  out of {historyCount} repository decisions.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Empty State */}
        {!selectedEntity && !query.trim() && (
          <div className="dev-card flex flex-col items-center justify-center gap-3 p-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-strong)] bg-[var(--primary-soft)] text-[var(--primary-text)]">
              <Search className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <p
                className="text-2xl font-normal text-[var(--text)]"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                Pick a file to build its{' '}
                <em className="italic text-[var(--primary-text)]">architectural brief.</em>
              </p>
              <p className="max-w-md text-xs leading-relaxed text-[var(--text-muted)]">
                Search above or choose a hotspot below to inspect active invariants, past reverts,
                line-level blame, and who to ask before making changes.
              </p>
            </div>
          </div>
        )}

        {/* Preflight, Hotspots, Constant Timeline, Cypher Summary & Impact Advisor */}
        {preflightData && (
          <div className="space-y-5 pt-2">
            {/* Hotspot Map */}
            {preflightData.hotspots.length > 0 && (
              <section className="dev-card space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.12em] text-[var(--text)]">
                      <Flame className="h-4 w-4 text-[var(--amber)]" />
                      Regression Hotspot Map &amp; Modification Risk Badges
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      Click any tracked file to open its decision brief and line-level Why Blame inspector.
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 font-mono text-xs font-semibold ${riskBadgeClass(preflightData.risk_level)}`}
                  >
                    Repo Posture: {preflightData.risk_badge}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {preflightData.hotspots.map((h) => {
                    const cleanFile = stripFilePrefix(h.file);
                    return (
                      <button
                        key={h.file}
                        type="button"
                        onClick={() =>
                          selectEntity(
                            entityFromHotspot(
                              h.file,
                              h.active_count + h.reverted_or_superseded_count,
                            ),
                          )
                        }
                        className="group space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-lowest)] p-3.5 text-left transition-all hover:border-[var(--border-strong)] hover:bg-[var(--surface-raised)] cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-xs font-semibold text-[var(--text)] group-hover:text-[var(--primary-text)]">
                            {cleanFile}
                          </span>
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${riskBadgeClass(h.risk_level)}`}
                          >
                            {h.risk_badge}
                          </span>
                        </div>
                        <p className="line-clamp-1 text-[11px] text-[var(--text-muted)]">
                          {h.top_decision}
                        </p>
                        <p className="font-mono text-[10px] text-[var(--text-subtle)] tabular-nums">
                          {h.active_count} active · {h.reverted_or_superseded_count} reverted/superseded
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* AST Constant & Config Value Evolution Timeline */}
            {preflightData.constant_timeline.length > 0 && (
              <section className="dev-card space-y-3.5 p-5">
                <h3 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.12em] text-[var(--text)]">
                  <Sparkles className="h-4 w-4 text-[var(--primary)]" />
                  AST Constant &amp; Config Value Evolution Timeline
                </h3>
                <div className="space-y-2.5">
                  {preflightData.constant_timeline.map((ct) => (
                    <div
                      key={`${ct.file}:${ct.name}`}
                      className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-lowest)] p-3.5 font-mono text-xs"
                    >
                      <div>
                        <span className="font-semibold text-[var(--primary-text)]">{ct.name}</span>
                        <span className="ml-2 text-[var(--text-subtle)]">({stripFilePrefix(ct.file)})</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {ct.transitions.map((tr, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[var(--text)]"
                          >
                            <span className="text-[var(--text-muted)]">{tr.old_value ?? 'init'}</span>
                            <ArrowRight className="h-3 w-3 text-[var(--primary)]" />
                            <span className="font-semibold text-[var(--emerald-text)]">{tr.new_value}</span>
                            <span className="text-[10px] text-[var(--text-subtle)]">({tr.source_id})</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Pre-Flight Diff Check Analyzer */}
            <section className="dev-card space-y-3.5 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-[var(--text)]">
                    Pre-Flight Impact &amp; Diff Analyzer
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Paste a unified{' '}
                    <code className="rounded border border-[var(--border)] bg-[var(--surface-lowest)] px-1 py-0.5 font-mono text-[var(--primary-text)]">
                      git diff
                    </code>{' '}
                    to check modified files and constants against ACTIVE decisions and past reverts.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const sampleFile = stripFilePrefix(preflightData.hotspots[0]?.file || 'src/retry.py');
                      const sample = `diff --git a/${sampleFile} b/${sampleFile}\n--- a/${sampleFile}\n+++ b/${sampleFile}\n@@ -12,3 +12,3 @@\n-ALPN_PROTOCOLS = ['http/1.1']\n+ALPN_PROTOCOLS = ['h2', 'http/1.1']`;
                      setDiffText(sample);
                      handleRunDiffPreflight(sample);
                    }}
                    className="dev-btn-secondary px-3 py-1.5 font-mono text-xs cursor-pointer"
                  >
                    Load Sample Diff
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRunDiffPreflight()}
                    disabled={isRunningPreflight}
                    className="dev-btn-primary px-3.5 py-1.5 font-mono text-xs cursor-pointer disabled:opacity-60"
                  >
                    {isRunningPreflight ? 'Checking…' : 'Run Pre-Flight Check'}
                  </button>
                </div>
              </div>

              <textarea
                value={diffText}
                onChange={(e) => setDiffText(e.target.value)}
                rows={3}
                placeholder="Paste git diff here (e.g. +++ b/src/urllib3/util/ssl_.py)..."
                aria-label="Unified git diff for pre-flight check"
                className="dev-input w-full p-3 font-mono text-xs leading-relaxed"
              />

              {preflightData.warnings.length > 0 && (
                <div className="space-y-2">
                  {preflightData.warnings.map((w, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2.5 rounded-xl border border-[var(--amber-border)] bg-[var(--amber-soft)] p-3 text-xs"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--amber)]" />
                      <div>
                        <span className="font-mono font-semibold text-[var(--amber-text)]">
                          [{w.severity}]{' '}
                        </span>
                        <span className="text-[var(--text)]">{w.message}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Neo4j Cypher Repository Architectural Summary & Who to Ask */}
            {repoSummary && (
              <section className="dev-card space-y-3.5 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-3">
                  <div className="space-y-1">
                    <h3 className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-[var(--primary-text)]">
                      Neo4j Cypher Repository Architectural Summary — {repoSummary.full_name}
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--text)]">
                      {repoSummary.overview}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCypherQuery((prev) => !prev)}
                    className="dev-btn-secondary shrink-0 px-3 py-1.5 font-mono text-[11px] cursor-pointer"
                  >
                    {showCypherQuery ? 'Hide Cypher Query' : 'Show Neo4j Cypher'}
                  </button>
                </div>

                {showCypherQuery && (
                  <pre className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface-lowest)] p-3.5 font-mono text-[11px] leading-relaxed text-[var(--primary-text)]">
                    {repoSummary.cypher_query}
                  </pre>
                )}

                {repoSummary.top_maintainers.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[var(--text-subtle)]">
                      <Users className="h-3.5 w-3.5 text-[var(--primary)]" />
                      Who to ask:
                    </span>
                    {repoSummary.top_maintainers.map((m) => (
                      <span
                        key={m.login}
                        className="rounded-full border border-[var(--border-strong)] bg-[var(--primary-soft)] px-2.5 py-0.5 text-[11px] text-[var(--primary-text)]"
                      >
                        @{m.login}
                      </span>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Neo4j Add-On vs. Feature Removal Impact Advisor */}
            <section className="dev-card space-y-4 border-[var(--border-strong)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-[var(--primary-text)]">
                    Neo4j Feature Add-On &amp; Removal Impact Advisor (Cypher Multi-Hop)
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Check if an add-on already exists (blast radius) or what breaks if you remove or change a feature.
                  </p>
                </div>
                <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-lowest)] p-1">
                  <button
                    type="button"
                    onClick={() => handleRunImpactAdvisor('add')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-xs font-semibold transition-colors cursor-pointer ${
                      impactMode === 'add'
                        ? 'badge-emerald'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add-On
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRunImpactAdvisor('remove')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-xs font-semibold transition-colors cursor-pointer ${
                      impactMode === 'remove'
                        ? 'badge-rose'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    <Minus className="h-3.5 w-3.5" />
                    Remove / Modify
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="text"
                  value={impactFeature}
                  onChange={(e) => setImpactFeature(e.target.value)}
                  placeholder="Enter feature, add-on, constant, or file (e.g. retry, ALPN_PROTOCOLS, timeout)..."
                  aria-label="Feature or constant for impact advisor"
                  className="dev-input min-w-[220px] flex-1 px-3.5 py-2 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => handleRunImpactAdvisor()}
                  disabled={isRunningImpact}
                  className="dev-btn-primary px-4 py-2 font-mono text-xs cursor-pointer disabled:opacity-60"
                >
                  {isRunningImpact ? 'Querying Neo4j…' : 'Analyze in Neo4j'}
                </button>
              </div>

              {impactResult && (
                <div className="space-y-3.5 pt-1">
                  <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-lowest)] p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[var(--text)]">
                        {impactResult.mode === 'add'
                          ? impactResult.already_exists
                            ? '✓ Already Added / Attempted in History'
                            : '✦ New Add-On — Not Yet Added in History'
                          : `⚠ Removal & Change Impact Report for "${impactResult.feature}"`}
                      </span>
                      {impactResult.who_to_ask.length > 0 && (
                        <span className="font-mono text-[11px] text-[var(--primary-text)]">
                          Consult: {impactResult.who_to_ask.map((u) => `@${u}`).join(', ')}
                        </span>
                      )}
                    </div>
                    <p className="leading-relaxed text-[var(--text-muted)]">
                      {impactResult.recommendation}
                    </p>
                    <pre className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5 font-mono text-[10px] text-[var(--text-subtle)]">
                      {impactResult.cypher_query}
                    </pre>
                  </div>

                  {impactResult.mode === 'add' && (
                    <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-2">
                      <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-lowest)] p-3.5">
                        <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--emerald-text)]">
                          When &amp; How It Was Added Before
                        </h4>
                        {impactResult.existing_history.length === 0 ? (
                          <p className="text-[var(--text-muted)]">
                            No prior implementation found in the graph—this is a net-new feature/add-on.
                          </p>
                        ) : (
                          impactResult.existing_history.map((h) => (
                            <div
                              key={h.decision_id}
                              className="space-y-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3"
                            >
                              <div className="flex items-center justify-between font-mono text-[11px]">
                                <span className="text-[var(--primary-text)]">
                                  {h.date} · @{h.author}
                                </span>
                                <span className="badge-emerald rounded px-1.5 py-0.5 text-[10px]">
                                  {h.state}
                                </span>
                              </div>
                              <p className="font-semibold text-[var(--text)]">{h.summary}</p>
                              <p className="text-[11px] text-[var(--text-muted)]">How: {h.how_added}</p>
                              {h.quote && (
                                <p className="text-[11px] italic text-[var(--text-subtle)]">
                                  “{h.quote}” ({h.source_id})
                                </p>
                              )}
                            </div>
                          ))
                        )}
                      </div>

                      <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-lowest)] p-3.5">
                        <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--amber-text)]">
                          What Else Will Be Affected (Blast Radius)
                        </h4>
                        {impactResult.affected_if_added.map((af) => (
                          <div
                            key={af.path}
                            className="space-y-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3"
                          >
                            <div className="flex items-center justify-between font-mono text-[11px]">
                              <span className="font-semibold text-[var(--text)]">{stripFilePrefix(af.path)}</span>
                              <span className="text-[var(--amber-text)]">{af.risk_badge}</span>
                            </div>
                            <p className="text-[11px] text-[var(--text-muted)]">{af.reason}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {impactResult.mode === 'remove' && (
                    <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-3">
                      <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-lowest)] p-3.5">
                        <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--secondary-text)]">
                          Related Pull Requests ({impactResult.related_pull_requests.length})
                        </h4>
                        {impactResult.related_pull_requests.map((pr, idx) => (
                          <div
                            key={idx}
                            className="space-y-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3"
                          >
                            <div className="flex items-center justify-between font-mono text-[10px] text-[var(--text-subtle)]">
                              <span>{pr.source_id}</span>
                              <span>
                                {pr.date} · @{pr.author}
                              </span>
                            </div>
                            <p className="font-medium text-[var(--text)]">{pr.summary}</p>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-lowest)] p-3.5">
                        <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--amber-text)]">
                          Required Co-Changes
                        </h4>
                        {impactResult.required_co_changes.map((co) => (
                          <div
                            key={co.path}
                            className="space-y-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3"
                          >
                            <p className="font-mono font-semibold text-[var(--text)]">{stripFilePrefix(co.path)}</p>
                            <p className="text-[11px] text-[var(--text-muted)]">{co.reason}</p>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-2 rounded-xl border border-[var(--rose-border)] bg-[var(--surface-lowest)] p-3.5">
                        <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--rose-text)]">
                          Risks &amp; Verbatim Evidence
                        </h4>
                        {impactResult.what_could_go_wrong.map((w, idx) => (
                          <div
                            key={idx}
                            className="space-y-1 rounded-lg border border-[var(--rose-border)] bg-[var(--surface)] p-3"
                          >
                            <span className="font-mono text-[10px] font-bold text-[var(--rose-text)]">
                              [{w.severity}]
                            </span>
                            <p className="font-semibold text-[var(--text)]">{w.risk_title}</p>
                            <p className="text-[11px] text-[var(--text-muted)]">{w.explanation}</p>
                          </div>
                        ))}
                        {impactResult.supporting_evidence.map((ev, idx) => (
                          <blockquote
                            key={idx}
                            className="rounded-lg border-l-2 border-[var(--emerald)] bg-[var(--surface)] p-2.5 text-[11px] italic text-[var(--text-muted)]"
                          >
                            “{ev.quote}” —{' '}
                            <span className="font-mono not-italic text-[var(--emerald-text)]">
                              {ev.source_id}
                            </span>
                          </blockquote>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
