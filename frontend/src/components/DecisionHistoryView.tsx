import React, { useState, useEffect, useMemo } from 'react';
import type { Repository, Decision, DecisionListItem, DecisionState, QuestionContext } from '../types';
import { fetchRepositoryDecisionHistory, fetchRepositoryDecisions } from '../services/api';
import { DecisionDrawer } from './DecisionDrawer';
import {
  Layers,
  Check,
  ArrowRight,
  X,
  HelpCircle,
  Calendar,
  GitPullRequest,
  Tag,
  ExternalLink,
  Search,
  AlertCircle,
  AlertTriangle,
  GitBranch,
  RotateCcw,
  ArrowUpDown,
  GitMerge,
  Sparkles,
} from 'lucide-react';

type SortOrder = 'newest' | 'oldest' | 'state';

const EMPTY_DECISIONS: DecisionListItem[] = [];

const STATE_ORDER: Record<DecisionState, number> = {
  ACTIVE: 0,
  UNRESOLVED: 1,
  REJECTED: 2,
  SUPERSEDED: 3,
};

function entityDisplayName(ent: string): string {
  const colon = ent.lastIndexOf(':');
  if (colon >= 0 && colon < ent.length - 1) {
    return ent.slice(colon + 1);
  }
  return ent;
}

function parseDateMs(value?: string | null): number | null {
  if (!value) return null;
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? null : parsed;
}

function formatHistoryDate(value?: string | null): string {
  if (!value) return 'date unknown';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'date unknown';
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function getYearLabel(value?: string | null): string {
  if (!value) return 'Undated';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'Undated';
  return String(parsed.getFullYear());
}

interface DecisionHistoryViewProps {
  selectedRepo: Repository | null;
  questionContext: QuestionContext | null;
  onAskQuestion: () => void;
}

const FILTER_STATES: ReadonlyArray<'ALL' | DecisionState> = [
  'ALL',
  'ACTIVE',
  'SUPERSEDED',
  'REJECTED',
  'UNRESOLVED',
];

const FILTER_LABELS: Record<'ALL' | DecisionState, string> = {
  ALL: 'All',
  ACTIVE: 'Active',
  SUPERSEDED: 'Superseded',
  REJECTED: 'Rejected',
  UNRESOLVED: 'Needs Review',
};

export const DecisionHistoryView: React.FC<DecisionHistoryViewProps> = ({
  selectedRepo,
  questionContext,
  onAskQuestion,
}) => {
  const [loadState, setLoadState] = useState<{
    key: string;
    items: DecisionListItem[];
    error: string | null;
  }>({ key: '', items: [], error: null });
  const [retryToken, setRetryToken] = useState(0);

  // Filters & sorting
  const [stateFilter, setStateFilter] = useState<'ALL' | DecisionState>('ALL');
  const [entityQuery, setEntityQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [dismissedQuestion, setDismissedQuestion] = useState<QuestionContext | null>(null);

  // Selected decision scoped to current repository
  const [selection, setSelection] = useState<{ repoId: string; id: string | null }>({
    repoId: '',
    id: null,
  });

  const repoId = selectedRepo?.id ?? '';
  const scopedQuestion =
    repoId && questionContext?.repositoryId === repoId ? questionContext : null;
  const activeQuestion =
    scopedQuestion && dismissedQuestion !== scopedQuestion ? scopedQuestion : null;
  const selectedDecisionId = selection.repoId === repoId ? selection.id : null;
  const setSelectedDecisionId = (id: string | null) => setSelection({ repoId, id });

  const activeEntityId = activeQuestion?.response.entity?.id ?? null;
  const hasInlineQuestionDecisions = Boolean(activeQuestion && !activeEntityId);
  const inlineQuestionItems = useMemo<DecisionListItem[]>(() => {
    if (!hasInlineQuestionDecisions || !activeQuestion) return [];
    return activeQuestion.response.decisions.map(
      (decision: Decision): DecisionListItem => ({
        id: decision.id,
        summary: decision.summary,
        state: decision.state,
        date: decision.effective_at,
        source_url: decision.source.url,
        entities: [],
        supersedes: decision.supersedes,
        superseded_by: decision.superseded_by,
        rule: decision.rule,
      }),
    );
  }, [hasInlineQuestionDecisions, activeQuestion]);

  const requestKey =
    repoId && !hasInlineQuestionDecisions
      ? `${repoId}|${activeEntityId ?? 'all'}|${retryToken}`
      : '';

  useEffect(() => {
    if (!requestKey || !repoId) return;

    let cancelled = false;
    const keyForRequest = requestKey;

    const load = async (): Promise<DecisionListItem[]> => {
      if (activeEntityId) {
        const data = await fetchRepositoryDecisions(repoId, { entity_id: activeEntityId, limit: 200 });
        return data.items;
      }
      const data = await fetchRepositoryDecisionHistory(repoId);
      return data.items;
    };

    load()
      .then((items) => {
        if (!cancelled) setLoadState({ key: keyForRequest, items, error: null });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadState({
          key: keyForRequest,
          items: [],
          error:
            err instanceof Error
              ? err.message
              : activeEntityId
                ? 'Failed to load question-related decision history'
                : 'Failed to load repository decision history',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [requestKey, repoId, activeEntityId]);

  const allDecisions = useMemo(
    () =>
      !repoId
        ? EMPTY_DECISIONS
        : hasInlineQuestionDecisions
          ? inlineQuestionItems
          : loadState.key === requestKey
            ? loadState.items
            : EMPTY_DECISIONS,
    [repoId, hasInlineQuestionDecisions, inlineQuestionItems, loadState, requestKey],
  );
  const error =
    !repoId || hasInlineQuestionDecisions || loadState.key !== requestKey ? null : loadState.error;
  const isLoading = Boolean(requestKey) && loadState.key !== requestKey;

  // Live state counts derived strictly from fetched API data
  const stateCounts = useMemo(
    () =>
      allDecisions.reduce<Record<DecisionState, number>>(
        (acc, d) => {
          acc[d.state] = (acc[d.state] || 0) + 1;
          return acc;
        },
        { ACTIVE: 0, SUPERSEDED: 0, REJECTED: 0, UNRESOLVED: 0 },
      ),
    [allDecisions],
  );

  const displayedDecisions = useMemo(() => {
    const q = entityQuery.toLowerCase().trim();
    const filtered = allDecisions.filter((d) => {
      if (stateFilter !== 'ALL' && d.state !== stateFilter) return false;
      if (!q) return true;
      const matchesSummary = d.summary.toLowerCase().includes(q);
      const matchesEntity = d.entities.some((e) => e.toLowerCase().includes(q));
      const matchesId = d.id.toLowerCase().includes(q);
      const matchesRule = d.rule ? d.rule.toLowerCase().includes(q) : false;
      return matchesSummary || matchesEntity || matchesId || matchesRule;
    });

    return [...filtered].sort((a, b) => {
      if (sortOrder === 'state') {
        const diff = (STATE_ORDER[a.state] ?? 99) - (STATE_ORDER[b.state] ?? 99);
        if (diff !== 0) return diff;
      }
      const timeA = parseDateMs(a.date);
      const timeB = parseDateMs(b.date);
      if (timeA === null && timeB === null) return 0;
      if (timeA === null) return 1;
      if (timeB === null) return -1;
      return sortOrder === 'oldest' ? timeA - timeB : timeB - timeA;
    });
  }, [allDecisions, stateFilter, entityQuery, sortOrder]);

  // Count decisions per geological year stratum (pure memo, zero mutation in render)
  const yearCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const d of displayedDecisions) {
      const y = getYearLabel(d.date);
      counts[y] = (counts[y] || 0) + 1;
    }
    return counts;
  }, [displayedDecisions]);

  const hasActiveFilters = stateFilter !== 'ALL' || entityQuery.trim().length > 0;
  const selectedDecisionItem = allDecisions.find((d) => d.id === selectedDecisionId);

  const clearFilters = () => {
    setStateFilter('ALL');
    setEntityQuery('');
  };

  const getStateConfig = (state: DecisionState) => {
    switch (state) {
      case 'ACTIVE':
        return {
          containerClass: 'status-card-active',
          badgeClass: 'status-badge-active',
          accentColor: 'var(--emerald, var(--evidence-emerald))',
          icon: <Check className="w-3 h-3 stroke-[2.5] status-icon-active" />,
          label: 'Active',
          summaryClass: 'text-[var(--text)] font-semibold',
          dotClass: 'status-dot-active',
        };
      case 'SUPERSEDED':
        return {
          containerClass: 'status-card-superseded opacity-85 hover:opacity-100',
          badgeClass: 'status-badge-superseded',
          accentColor: 'var(--slate, var(--text-subtle))',
          icon: <ArrowRight className="w-3 h-3 status-icon-superseded" />,
          label: 'Superseded',
          summaryClass: 'text-[var(--text-muted)] font-medium line-through',
          dotClass: 'status-dot-superseded',
        };
      case 'REJECTED':
        return {
          containerClass: 'status-card-rejected',
          badgeClass: 'status-badge-rejected',
          accentColor: 'var(--rose, var(--refusal-rose))',
          icon: <X className="w-3 h-3 stroke-[2.5] status-icon-rejected" />,
          label: 'Rejected',
          summaryClass: 'text-[var(--text)] font-semibold',
          dotClass: 'status-dot-rejected',
        };
      case 'UNRESOLVED':
        return {
          containerClass: 'status-card-unresolved',
          badgeClass: 'status-badge-unresolved',
          accentColor: 'var(--amber, var(--rationale-amber))',
          icon: <HelpCircle className="w-3 h-3 status-icon-unresolved" />,
          label: 'Needs Review',
          summaryClass: 'text-[var(--text)] font-semibold',
          dotClass: 'status-dot-unresolved',
        };
      default:
        return {
          containerClass: 'bg-[var(--surface)] border border-[var(--border)]',
          badgeClass: 'bg-[var(--surface-lowest)] text-[var(--text-muted)] border border-[var(--border)]',
          accentColor: 'var(--secondary)',
          icon: <Layers className="w-3 h-3 text-[var(--secondary-text,var(--secondary))]" />,
          label: state,
          summaryClass: 'text-[var(--text)] font-semibold',
          dotClass: 'bg-[var(--secondary)]',
        };
    }
  };

  const statItems: Array<{
    key: 'ALL' | DecisionState;
    label: string;
    value: number;
    dotColor: string;
  }> = [
    { key: 'ALL', label: 'Total', value: allDecisions.length, dotColor: 'var(--primary)' },
    {
      key: 'ACTIVE',
      label: 'Active',
      value: stateCounts.ACTIVE,
      dotColor: 'var(--emerald, var(--evidence-emerald))',
    },
    {
      key: 'SUPERSEDED',
      label: 'Superseded',
      value: stateCounts.SUPERSEDED,
      dotColor: 'var(--slate, var(--text-subtle))',
    },
    {
      key: 'REJECTED',
      label: 'Rejected',
      value: stateCounts.REJECTED,
      dotColor: 'var(--rose, var(--refusal-rose))',
    },
    {
      key: 'UNRESOLVED',
      label: 'Unresolved',
      value: stateCounts.UNRESOLVED,
      dotColor: 'var(--amber, var(--rationale-amber))',
    },
  ];

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] w-full bg-transparent text-[var(--text)]">
      {/* Main Geological Strata Ledger */}
      <div className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9 space-y-6">
        {/* Editorial Page Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[var(--border)]">
          <div className="space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase tracking-[0.18em] text-[var(--text-subtle)]">
              <Layers className="w-3.5 h-3.5 text-[var(--primary-text,var(--primary))]" />
              <span>Architectural Ledger</span>
              {repoId && (
                <>
                  <span aria-hidden="true">/</span>
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] normal-case tracking-normal font-medium text-[11px]">
                    <GitBranch className="w-3 h-3 text-[var(--primary-text,var(--primary))]" />
                    <span className="truncate max-w-[220px]">{selectedRepo?.name || repoId}</span>
                  </span>
                </>
              )}
            </div>

            <h1
              className="text-3xl sm:text-4xl lg:text-[42px] leading-[1.08] tracking-tight text-[var(--text)] font-normal"
              style={{ fontFamily: 'var(--font-serif)' }}
            >
              Decision{' '}
              <span className="italic text-[var(--primary-text,var(--primary))]">Lineage</span>
            </h1>

            <p className="text-sm text-[var(--text-muted)] max-w-2xl leading-relaxed">
              Verified geological record of architectural choices, rationale, and supersession events extracted from pull requests, commits, and discussions.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onAskQuestion}
              className="dev-btn-secondary inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--primary-text,var(--primary))]" />
              <span>Ask in Workspace</span>
            </button>
          </div>
        </header>

        {repoId && (
          <>
            {/* Architectural Hairline KPI Summary Strip */}
            <section
              aria-label="Decision counts by state"
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 rounded-2xl overflow-hidden border border-[var(--border)] bg-[var(--surface)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle,var(--border))]"
            >
              {statItems.map((stat) => {
                const isSelected = stateFilter === stat.key;
                return (
                  <button
                    key={stat.key}
                    type="button"
                    onClick={() => setStateFilter(stat.key)}
                    aria-pressed={isSelected}
                    className="relative flex flex-col items-start justify-between gap-2 px-4 py-3.5 text-left transition-colors cursor-pointer hover:bg-[var(--surface-raised)]"
                    style={{
                      backgroundColor: isSelected
                        ? 'color-mix(in srgb, var(--primary) 8%, var(--surface-raised))'
                        : undefined,
                    }}
                  >
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[2px]"
                        style={{ backgroundColor: 'var(--primary)' }}
                      />
                    )}
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: stat.dotColor }}
                      />
                      <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--text-subtle)] truncate">
                        {stat.label}
                      </span>
                    </div>
                    <span
                      className="text-3xl leading-none text-[var(--text)] tabular-nums font-normal"
                      style={{ fontFamily: 'var(--font-serif)' }}
                    >
                      {isLoading ? '—' : stat.value}
                    </span>
                  </button>
                );
              })}
            </section>

            {/* Scoped Question Banner OR Repo-wide Ledger Notice */}
            {activeQuestion ? (
              <div
                className="relative overflow-hidden p-4 sm:p-5 pl-6 rounded-2xl border border-[var(--border-strong)] flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--primary) 6%, var(--surface))',
                }}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 top-3.5 bottom-3.5 w-[3px] rounded-r-full"
                  style={{ backgroundColor: 'var(--primary)' }}
                />
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-semibold uppercase tracking-[0.16em] text-[var(--primary-text,var(--primary))]">
                      <Sparkles className="w-3 h-3" />
                      <span>History Scoped by Question</span>
                    </span>
                    {activeQuestion.response.entity && (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--surface-lowest)] border border-[var(--border)] text-[var(--secondary-text,var(--secondary))] font-mono text-[11px]">
                        <Tag className="w-3 h-3" />
                        <span>{activeQuestion.response.entity.label}</span>
                      </span>
                    )}
                  </div>
                  <p
                    className="text-lg sm:text-xl italic text-[var(--text)] leading-snug"
                    style={{ fontFamily: 'var(--font-serif)' }}
                  >
                    "{activeQuestion.question}"
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setDismissedQuestion(scopedQuestion)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--surface-lowest)] hover:bg-[var(--surface-hover)] border border-[var(--border)] hover:border-[var(--border-strong)] text-xs font-mono text-[var(--text-muted)] hover:text-[var(--text)] transition-colors shrink-0 cursor-pointer self-start"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Show all decisions</span>
                </button>
              </div>
            ) : (
              <div className="px-4 py-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text-muted)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start sm:items-center gap-2.5">
                  <Layers className="w-4 h-4 text-[var(--primary-text,var(--primary))] shrink-0 mt-0.5 sm:mt-0" />
                  <p className="leading-relaxed">
                    Showing every decision recorded for{' '}
                    <span className="text-[var(--text)] font-medium font-mono">
                      {selectedRepo?.name || repoId}
                    </span>
                    . Ask a question in the Workspace to narrow the history to one entity.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onAskQuestion}
                  className="text-xs font-mono text-[var(--primary-text,var(--primary))] hover:text-[var(--text)] transition-colors shrink-0 cursor-pointer self-start sm:self-auto"
                >
                  Ask about this repository →
                </button>
              </div>
            )}

            {/* Toolbar: Segmented Filter + Search + Sort */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div
                className="filter-segment-group"
                role="group"
                aria-label="Filter decisions by state"
              >
                {FILTER_STATES.map((st) => {
                  const isActive = stateFilter === st;
                  const count = st === 'ALL' ? allDecisions.length : stateCounts[st];
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStateFilter(st)}
                      aria-pressed={isActive}
                      data-state-filter={st}
                      className="filter-segment cursor-pointer"
                    >
                      <span>{FILTER_LABELS[st]}</span>
                      {!isLoading && (
                        <span className="filter-segment-count tabular-nums">{count}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--text-subtle)]" />
                  <input
                    type="text"
                    value={entityQuery}
                    onChange={(e) => setEntityQuery(e.target.value)}
                    placeholder="Search decisions..."
                    aria-label="Filter decisions"
                    className="dev-input w-full sm:w-56 lg:w-64 pl-9 pr-8 py-2 rounded-xl text-xs font-mono"
                  />
                  {entityQuery && (
                    <button
                      type="button"
                      onClick={() => setEntityQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-[var(--text-subtle)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--surface-lowest)] border border-[var(--border)] text-xs font-mono text-[var(--text-muted)] shrink-0">
                  <ArrowUpDown className="w-3.5 h-3.5 text-[var(--secondary-text,var(--secondary))]" />
                  <span className="sr-only">Sort decisions</span>
                  <select
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                    className="bg-transparent text-[var(--text)] focus:outline-none cursor-pointer"
                  >
                    <option value="newest" className="bg-[var(--surface)] text-[var(--text)]">
                      Newest first
                    </option>
                    <option value="oldest" className="bg-[var(--surface)] text-[var(--text)]">
                      Oldest first
                    </option>
                    <option value="state" className="bg-[var(--surface)] text-[var(--text)]">
                      By state
                    </option>
                  </select>
                </label>
              </div>
            </div>

            {/* Supersession Rule Footnote */}
            <div className="px-4 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle,var(--border))] text-[11px] font-mono text-[var(--text-subtle)] flex items-start gap-2.5 leading-relaxed">
              <AlertTriangle className="w-3.5 h-3.5 text-[var(--primary-text,var(--primary))] shrink-0 mt-0.5" />
              <p>
                <strong className="text-[var(--text-muted)] font-semibold">Supersession Rule:</strong>{' '}
                A newer decision does not automatically supersede an older one — it is marked superseded only when corroborated by a documented lineage rule (e.g. revert commit or config key change).
              </p>
            </div>
          </>
        )}

        {/* Loading Skeleton */}
        {isLoading && (
          <div className="space-y-3 pl-8 relative animate-pulse" aria-busy="true" aria-label="Loading decisions">
            <div className="absolute left-[11px] top-4 bottom-4 w-px bg-[var(--border)] pointer-events-none" />
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="relative">
                <div className="absolute -left-[25px] top-5 w-2.5 h-2.5 rounded-full bg-[var(--surface-hover)]" />
                <div className="rounded-xl bg-[var(--surface)] border border-[var(--border)] p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="h-5 w-20 rounded-full bg-[var(--surface-hover)]" />
                      <div className="h-4 w-28 rounded bg-[var(--surface-hover)]" />
                    </div>
                    <div className="h-4 w-24 rounded bg-[var(--surface-hover)]" />
                  </div>
                  <div className="h-4 w-5/6 rounded bg-[var(--surface-hover)]" />
                  <div className="h-3.5 w-1/2 rounded bg-[var(--surface-hover)]" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Error State with Retry */}
        {!isLoading && error && (
          <div
            className="p-5 rounded-2xl bg-[var(--surface)] border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            style={{ borderColor: 'color-mix(in srgb, var(--rose, var(--refusal-rose)) 45%, transparent)' }}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-semibold text-sm text-[var(--rose-text,var(--refusal-rose))]">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Failed to load decisions</span>
              </div>
              <p className="text-xs font-mono text-[var(--text-muted)]">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => setRetryToken((t) => t + 1)}
              className="dev-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-mono font-medium shrink-0 cursor-pointer self-start sm:self-auto"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Empty / Zero-Matches State */}
        {!isLoading && !error && displayedDecisions.length === 0 && (
          <div className="p-10 rounded-2xl bg-[var(--surface)] border border-dashed border-[var(--border)] text-center space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-[var(--surface-lowest)] border border-[var(--border)] flex items-center justify-center mx-auto text-[var(--secondary-text,var(--secondary))]">
              <Layers className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3
                className="text-xl text-[var(--text)] font-normal"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                {allDecisions.length === 0 ? 'No decisions recorded' : 'No decisions match filters'}
              </h3>
              <p className="text-xs font-mono text-[var(--text-subtle)] max-w-md mx-auto">
                {allDecisions.length === 0
                  ? 'This repository has no recorded decisions yet.'
                  : 'No decisions match the current state or entity filter for this repository.'}
              </p>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="dev-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-mono font-medium cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[var(--primary-text,var(--primary))]" />
                <span>Clear filters</span>
              </button>
            )}
          </div>
        )}

        {/* Results Meta Line */}
        {!isLoading && !error && displayedDecisions.length > 0 && (
          <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-subtle)] px-1 tabular-nums">
            <span>
              Showing <strong className="text-[var(--text-muted)]">{displayedDecisions.length}</strong> of{' '}
              <strong className="text-[var(--text-muted)]">{allDecisions.length}</strong>{' '}
              {allDecisions.length === 1 ? 'decision' : 'decisions'}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-[var(--primary-text,var(--primary))] hover:text-[var(--text)] transition-colors cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>
        )}

        {/* Geological Strata Provenance Spine */}
        {!isLoading && !error && displayedDecisions.length > 0 && (
          <div className="relative pl-8 space-y-3.5">
            {/* Hairline copper -> verdigris vertical spine */}
            <div
              aria-hidden="true"
              className="absolute left-[11px] top-4 bottom-4 w-px pointer-events-none"
              style={{
                background:
                  'linear-gradient(180deg, color-mix(in srgb, var(--primary) 55%, transparent) 0%, color-mix(in srgb, var(--secondary) 38%, transparent) 55%, var(--border-subtle, var(--border)) 100%)',
              }}
            />

            {displayedDecisions.map((decision, index) => {
              const style = getStateConfig(decision.state);
              const isSelected = selectedDecisionId === decision.id;
              const showYearHeader = sortOrder !== 'state';
              const yearLabel = showYearHeader ? getYearLabel(decision.date) : null;
              const prevYearLabel =
                showYearHeader && index > 0
                  ? getYearLabel(displayedDecisions[index - 1].date)
                  : null;
              const renderYearMarker = Boolean(yearLabel && yearLabel !== prevYearLabel);

              return (
                <React.Fragment key={decision.id}>
                  {renderYearMarker && yearLabel && (
                    <div className="relative pt-6 first:pt-1 pb-2 flex items-baseline gap-3.5">
                      <span
                        aria-hidden="true"
                        className="absolute -left-[26px] top-[34px] first:top-[14px] w-[11px] h-[11px] rounded-full bg-[var(--primary)] ring-4 ring-[var(--canvas)]"
                        style={{
                          boxShadow: '0 0 12px color-mix(in srgb, var(--primary) 45%, transparent)',
                        }}
                      />
                      <span
                        className="text-3xl sm:text-4xl leading-none tracking-tight text-[var(--text)] tabular-nums font-normal"
                        style={{ fontFamily: 'var(--font-serif)' }}
                      >
                        {yearLabel}
                      </span>
                      <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--text-subtle)] tabular-nums">
                        {yearCounts[yearLabel] ?? 0}{' '}
                        {(yearCounts[yearLabel] ?? 0) === 1 ? 'record' : 'records'}
                      </span>
                      <span className="flex-1 h-px bg-[var(--border)] self-center" />
                    </div>
                  )}

                  <div className="relative group">
                    {/* Glowing semantic stratum node */}
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[25px] top-5 w-2.5 h-2.5 rounded-full ${style.dotClass} ring-4 ring-[var(--canvas)] z-10 transition-transform duration-150 group-hover:scale-125`}
                      style={{
                        boxShadow: isSelected
                          ? `0 0 0 2px var(--primary), 0 0 12px color-mix(in srgb, ${style.accentColor} 50%, transparent)`
                          : `0 0 10px color-mix(in srgb, ${style.accentColor} 40%, transparent)`,
                      }}
                    />

                    {/* Editorial Specimen Card */}
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedDecisionId(decision.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedDecisionId(decision.id);
                        }
                      }}
                      className={`relative overflow-hidden rounded-xl border p-4 sm:p-5 pl-5 sm:pl-6 transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] hover:-translate-y-0.5 ${style.containerClass} ${
                        isSelected ? 'ring-2 ring-[var(--primary)]' : ''
                      }`}
                      style={{
                        boxShadow: isSelected
                          ? '0 0 0 1px var(--primary), 0 12px 32px color-mix(in srgb, var(--primary) 18%, transparent)'
                          : undefined,
                      }}
                    >
                      {/* Left-edge semantic specimen bar */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-0 top-3.5 bottom-3.5 w-[3px] rounded-r-full opacity-85 group-hover:opacity-100 transition-opacity"
                        style={{ backgroundColor: style.accentColor }}
                      />

                      {/* Top Row: State Pill, Specimen ID Stamp, Rule, Date & Source PR */}
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-[0.08em] border ${style.badgeClass}`}
                          >
                            {style.icon}
                            <span>{style.label}</span>
                          </span>

                          <span className="px-2 py-0.5 rounded-md bg-[var(--surface-lowest)] border border-[var(--border)] text-[10px] font-mono text-[var(--text-subtle)] tabular-nums">
                            {decision.id}
                          </span>

                          {decision.rule && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--surface-lowest)] border border-[var(--border)] text-[10px] font-mono text-[var(--secondary-text,var(--secondary))]">
                              <GitMerge className="w-3 h-3 shrink-0" />
                              <span>Rule: {decision.rule}</span>
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3 text-[11px] font-mono text-[var(--text-subtle)] tabular-nums shrink-0">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-[var(--secondary-text,var(--secondary))]" />
                            <span>{formatHistoryDate(decision.date)}</span>
                          </span>

                          {decision.source_url && (
                            <a
                              href={decision.source_url}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--surface-lowest)] border border-[var(--border)] text-[var(--primary-text,var(--primary))] hover:text-[var(--text)] hover:border-[var(--border-strong)] transition-colors"
                              title="Open original pull request"
                            >
                              <GitPullRequest className="w-3 h-3" />
                              <span>PR</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                        </div>
                      </div>

                      {/* Decision Summary Title */}
                      <p
                        className={`text-sm sm:text-[15px] leading-relaxed tracking-tight ${style.summaryClass}`}
                        style={{
                          fontFamily: 'var(--font-display)',
                          textDecorationColor:
                            decision.state === 'SUPERSEDED'
                              ? 'color-mix(in srgb, var(--slate, var(--text-subtle)) 60%, transparent)'
                              : undefined,
                        }}
                      >
                        {decision.summary}
                      </p>

                      {/* Footer: Entity Pills + Clear Lineage Status + Inspect CTA */}
                      <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle,var(--border))] flex flex-wrap items-center justify-between gap-2.5 text-[11px] font-mono">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          {decision.entities.length > 0 && (
                            <>
                              <Tag className="w-3 h-3 text-[var(--secondary-text,var(--secondary))] shrink-0" />
                              {decision.entities.slice(0, 6).map((ent) => (
                                <span
                                  key={ent}
                                  title={ent}
                                  className="px-2 py-0.5 rounded-md bg-[var(--surface-lowest)] text-[var(--secondary-text,var(--secondary))] border border-[var(--border)] text-[11px]"
                                >
                                  {entityDisplayName(ent)}
                                </span>
                              ))}
                              {decision.entities.length > 6 && (
                                <span className="px-2 py-0.5 rounded-md bg-[var(--surface-lowest)] text-[var(--text-subtle)] border border-[var(--border)] text-[10px] tabular-nums">
                                  +{decision.entities.length - 6} more
                                </span>
                              )}
                            </>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 shrink-0">
                          {decision.supersedes && decision.supersedes.length > 0 && (
                            <span
                              className="text-[var(--text-muted)] text-[11px] tabular-nums"
                              title={`Supersedes ${decision.supersedes.join(', ')}`}
                            >
                              {decision.supersedes.length === 1
                                ? `Supersedes ${decision.supersedes[0]}`
                                : `Supersedes ${decision.supersedes.length} earlier decisions`}
                            </span>
                          )}

                          {decision.superseded_by && decision.superseded_by.length > 0 && (
                            decision.state === 'SUPERSEDED' ? (
                              <span
                                className="inline-flex items-center gap-1 text-[var(--primary-text,var(--primary))] text-[11px] tabular-nums"
                                title={`Replaced by ${decision.superseded_by.join(', ')}`}
                              >
                                <ArrowRight className="w-3 h-3 shrink-0" />
                                <span>
                                  {decision.superseded_by.length === 1
                                    ? `Replaced by ${decision.superseded_by[0]}`
                                    : `Replaced by ${decision.superseded_by.length} decisions`}
                                </span>
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--surface-lowest)] border border-[var(--border)] text-[var(--amber-text,var(--rationale-amber))] text-[11px] tabular-nums"
                                title={`Recorded successor edge (${decision.superseded_by.join(', ')}) — click Inspect to review lineage`}
                              >
                                <GitMerge className="w-3 h-3 shrink-0" />
                                <span>
                                  {decision.superseded_by.length === 1
                                    ? `Successor: ${decision.superseded_by[0]}`
                                    : `Successors: ${decision.superseded_by.length}`}
                                </span>
                              </span>
                            )
                          )}

                          <span className="inline-flex items-center gap-1 text-[var(--secondary-text,var(--secondary))] group-hover:text-[var(--text)] font-medium transition-colors">
                            <span>Inspect</span>
                            <ArrowRight className="w-3 h-3 transition-transform duration-150 group-hover:translate-x-0.5" />
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>

      {/* Shared Decision Specimen Drawer */}
      <DecisionDrawer
        decisionId={selectedDecisionId}
        onClose={() => setSelectedDecisionId(null)}
        onSelectDecision={(id) => setSelectedDecisionId(id)}
        linkedEntities={selectedDecisionItem?.entities}
      />
    </div>
  );
};
