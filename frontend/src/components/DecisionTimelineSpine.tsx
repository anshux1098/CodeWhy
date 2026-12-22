import React, { useMemo, useState } from 'react';
import type { Decision, DecisionListItem, DecisionState } from '../types';
import {
  Check,
  ArrowRight,
  X,
  HelpCircle,
  GitPullRequest,
  Calendar,
  Layers,
} from 'lucide-react';

interface DecisionTimelineSpineProps {
  decisions: (Decision | DecisionListItem)[];
  activeDecisionId?: string | null;
  onSelectDecision: (decisionId: string) => void;
  title?: string;
  isLoading?: boolean;
}

function getDecisionDate(d: Decision | DecisionListItem): string | null {
  if ('effective_at' in d && d.effective_at) return d.effective_at;
  if ('recorded_at' in d && d.recorded_at) return d.recorded_at;
  if ('date' in d && d.date) return d.date;
  return null;
}

function getDateYear(dateStr: string | null): string {
  if (!dateStr) return 'Undated';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return 'Undated';
  return String(parsed.getFullYear());
}

function formatSpineDate(dateStr: string | null): string {
  if (!dateStr) return 'date unknown';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return 'date unknown';
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getSourceNumber(d: Decision | DecisionListItem): number | null {
  if ('source' in d && d.source?.number) return d.source.number;
  return null;
}

function getSourceUrl(d: Decision | DecisionListItem): string | null {
  if ('source' in d && d.source?.url) return d.source.url;
  if ('source_url' in d && d.source_url) return d.source_url;
  return null;
}

const STATE_OPTIONS: ReadonlyArray<'ALL' | DecisionState> = [
  'ALL',
  'ACTIVE',
  'SUPERSEDED',
  'REJECTED',
  'UNRESOLVED',
];

const STATE_LABELS: Record<'ALL' | DecisionState, string> = {
  ALL: 'All',
  ACTIVE: 'Active',
  SUPERSEDED: 'Superseded',
  REJECTED: 'Rejected',
  UNRESOLVED: 'Review',
};

export const DecisionTimelineSpine: React.FC<DecisionTimelineSpineProps> = ({
  decisions,
  activeDecisionId,
  onSelectDecision,
  title = 'Timeline Spine',
  isLoading = false,
}) => {
  const [filterState, setFilterState] = useState<'ALL' | DecisionState>('ALL');

  const counts = useMemo(
    () =>
      decisions.reduce<Record<string, number>>((acc, d) => {
        acc[d.state] = (acc[d.state] || 0) + 1;
        return acc;
      }, {}),
    [decisions],
  );

  const filteredDecisions = useMemo(
    () => decisions.filter((d) => (filterState === 'ALL' ? true : d.state === filterState)),
    [decisions, filterState],
  );

  const getCardStyle = (state: DecisionState) => {
    switch (state) {
      case 'ACTIVE':
        return {
          container: 'status-card-active',
          badge: 'status-badge-active',
          icon: <Check className="w-2.5 h-2.5 stroke-[2.5] status-icon-active" />,
          label: 'Active',
          nodeDot: 'status-dot-active',
          accentVar: 'var(--emerald, var(--evidence-emerald))',
          summaryText: 'text-[var(--text)] font-medium',
        };
      case 'SUPERSEDED':
        return {
          container: 'status-card-superseded opacity-80 hover:opacity-100',
          badge: 'status-badge-superseded',
          icon: <ArrowRight className="w-2.5 h-2.5 status-icon-superseded" />,
          label: 'Superseded',
          nodeDot: 'status-dot-superseded',
          accentVar: 'var(--slate, var(--text-subtle))',
          summaryText: 'text-[var(--text-muted)] line-through',
        };
      case 'REJECTED':
        return {
          container: 'status-card-rejected',
          badge: 'status-badge-rejected',
          icon: <X className="w-2.5 h-2.5 stroke-[2.5] status-icon-rejected" />,
          label: 'Rejected',
          nodeDot: 'status-dot-rejected',
          accentVar: 'var(--rose, var(--refusal-rose))',
          summaryText: 'text-[var(--text)]',
        };
      case 'UNRESOLVED':
        return {
          container: 'status-card-unresolved',
          badge: 'status-badge-unresolved',
          icon: <HelpCircle className="w-2.5 h-2.5 status-icon-unresolved" />,
          label: 'Needs Review',
          nodeDot: 'status-dot-unresolved',
          accentVar: 'var(--amber, var(--rationale-amber))',
          summaryText: 'text-[var(--text)]',
        };
      default:
        return {
          container: 'bg-[var(--surface-raised)] border border-[var(--border)]',
          badge: 'bg-[var(--surface-lowest)] text-[var(--text-muted)] border border-[var(--border)]',
          icon: <Layers className="w-2.5 h-2.5" />,
          label: state,
          nodeDot: 'bg-[var(--primary)]',
          accentVar: 'var(--primary)',
          summaryText: 'text-[var(--text)]',
        };
    }
  };

  return (
    <aside
      className="flex flex-col h-full bg-[var(--surface)] border-r border-[var(--border)] w-full text-[var(--text)]"
      aria-label={title}
    >
      {/* Header with Title & Segmented Filter */}
      <div className="shrink-0 p-3.5 border-b border-[var(--border)] space-y-3 bg-[var(--surface)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-lg bg-[var(--surface-lowest)] text-[var(--primary-text,var(--primary))] border border-[var(--border)] shrink-0">
              <Layers className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.14em] text-[var(--text)] truncate">
                {title}
              </h2>
              <span className="text-[11px] font-mono text-[var(--text-subtle)] tabular-nums">
                {filteredDecisions.length} of {decisions.length} recorded
              </span>
            </div>
          </div>
        </div>

        {/* Segmented State Filters */}
        <div className="filter-segment-group" role="group" aria-label="Filter decisions by state">
          {STATE_OPTIONS.map((st) => {
            const isPressed = filterState === st;
            const count = st === 'ALL' ? decisions.length : counts[st];
            return (
              <button
                key={st}
                type="button"
                onClick={() => setFilterState(st)}
                aria-pressed={isPressed}
                data-state-filter={st}
                className="filter-segment cursor-pointer !min-h-[28px] !px-2 !text-[11px]"
              >
                <span>{STATE_LABELS[st]}</span>
                {count !== undefined && count > 0 && (
                  <span className="filter-segment-count tabular-nums">{count}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Geological Spine */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 space-y-2.5 relative">
        {/* Continuous hairline copper -> verdigris strata line */}
        {!isLoading && filteredDecisions.length > 0 && (
          <div
            aria-hidden="true"
            className="absolute left-[22px] top-4 bottom-4 w-px pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, color-mix(in srgb, var(--primary) 55%, transparent) 0%, color-mix(in srgb, var(--secondary) 35%, transparent) 55%, var(--border-subtle, var(--border)) 100%)',
            }}
          />
        )}

        {/* Skeleton Loader */}
        {isLoading && (
          <div className="space-y-3 py-1" aria-busy="true" aria-label="Loading timeline">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="relative pl-6 animate-pulse">
                <div className="absolute left-[4px] top-3.5 w-2.5 h-2.5 rounded-full bg-[var(--surface-hover)]" />
                <div className="p-3 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="h-4 w-16 rounded-full bg-[var(--surface-hover)]" />
                    <div className="h-3 w-20 rounded bg-[var(--surface-hover)]" />
                  </div>
                  <div className="h-3.5 w-full rounded bg-[var(--surface-hover)]" />
                  <div className="h-3 w-2/3 rounded bg-[var(--surface-hover)]" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Empty State */}
        {!isLoading && filteredDecisions.length === 0 && (
          <div className="my-6 p-5 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] text-center space-y-2">
            <Layers className="w-5 h-5 text-[var(--secondary-text,var(--secondary))] mx-auto" />
            <p className="text-xs font-mono text-[var(--text-muted)]">
              No decisions match state filter.
            </p>
            {filterState !== 'ALL' && (
              <button
                type="button"
                onClick={() => setFilterState('ALL')}
                className="text-[11px] font-mono text-[var(--primary-text,var(--primary))] hover:text-[var(--text)] transition-colors cursor-pointer"
              >
                Show all decisions
              </button>
            )}
          </div>
        )}

        {/* Chronological Strata Nodes */}
        {!isLoading &&
          filteredDecisions.map((decision, index) => {
            const isSelected = activeDecisionId === decision.id;
            const dateStr = getDecisionDate(decision);
            const yearLabel = getDateYear(dateStr);
            const prevYearLabel =
              index > 0 ? getDateYear(getDecisionDate(filteredDecisions[index - 1])) : null;
            const showYearMarker = yearLabel !== prevYearLabel;

            const sourceNum = getSourceNumber(decision);
            const sourceUrl = getSourceUrl(decision);
            const style = getCardStyle(decision.state);

            return (
              <React.Fragment key={decision.id}>
                {showYearMarker && (
                  <div className="relative pl-6 pt-3 first:pt-0 pb-1 flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="absolute left-[4px] w-[9px] h-[9px] rounded-full bg-[var(--primary)] ring-4 ring-[var(--surface)]"
                    />
                    <span
                      className="text-xl leading-none tracking-tight text-[var(--text)] tabular-nums"
                      style={{ fontFamily: 'var(--font-serif)' }}
                    >
                      {yearLabel}
                    </span>
                    <span className="flex-1 h-px bg-[var(--border)]" />
                  </div>
                )}

                <div className="relative pl-6 group">
                  {/* Glowing semantic node dot */}
                  <span
                    aria-hidden="true"
                    className={`absolute left-[3px] top-4 w-2.5 h-2.5 rounded-full ${style.nodeDot} ring-[3px] ring-[var(--surface)] z-10 transition-transform duration-150 group-hover:scale-125`}
                    style={{
                      boxShadow: isSelected
                        ? `0 0 0 2px var(--primary), 0 0 12px color-mix(in srgb, ${style.accentVar} 50%, transparent)`
                        : `0 0 10px color-mix(in srgb, ${style.accentVar} 42%, transparent)`,
                    }}
                  />

                  {/* Interactive Spine Card */}
                  <div
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    onClick={() => onSelectDecision(decision.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectDecision(decision.id);
                      }
                    }}
                    className={`p-3 rounded-xl border transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] ${style.container} ${
                      isSelected ? 'ring-2 ring-[var(--primary)] -translate-y-px' : 'hover:-translate-y-px'
                    }`}
                    style={{
                      boxShadow: isSelected
                        ? '0 0 0 1px var(--primary), 0 8px 20px color-mix(in srgb, var(--primary) 18%, transparent)'
                        : undefined,
                    }}
                  >
                    {/* Top Row: Status Badge + ID */}
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-mono font-semibold uppercase tracking-[0.06em] border ${style.badge}`}
                      >
                        {style.icon}
                        <span>{style.label}</span>
                      </span>

                      <span className="text-[10px] font-mono text-[var(--text-subtle)] truncate tabular-nums">
                        {decision.id}
                      </span>
                    </div>

                    {/* Summary */}
                    <p
                      className={`text-xs leading-snug line-clamp-2 ${style.summaryText}`}
                      style={{
                        textDecorationColor:
                          decision.state === 'SUPERSEDED'
                            ? 'color-mix(in srgb, var(--slate, var(--text-subtle)) 60%, transparent)'
                            : undefined,
                      }}
                    >
                      {decision.summary}
                    </p>

                    {/* Replaced-by link indicator */}
                    {decision.superseded_by && decision.superseded_by.length > 0 && (
                      <div className="mt-2 pt-1.5 border-t border-[var(--border-subtle,var(--border))] flex flex-wrap items-center gap-1 text-[10px] font-mono text-[var(--text-subtle)]">
                        <ArrowRight className="w-3 h-3 text-[var(--primary-text,var(--primary))] shrink-0" />
                        <span>Replaced by:</span>
                        <span className="font-medium text-[var(--text-muted)]">
                          {decision.superseded_by.join(', ')}
                        </span>
                      </div>
                    )}

                    {/* Footer: Date & Source PR */}
                    <div className="mt-2 flex items-center justify-between gap-2 text-[10px] font-mono text-[var(--text-subtle)] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-[var(--secondary-text,var(--secondary))]" />
                        <span>{formatSpineDate(dateStr)}</span>
                      </span>

                      {sourceNum != null &&
                        (sourceUrl ? (
                          <a
                            href={sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-[var(--primary-text,var(--primary))] hover:text-[var(--text)] hover:underline transition-colors"
                            title="Open source PR in new tab"
                          >
                            <GitPullRequest className="w-3 h-3" />
                            <span>#{sourceNum}</span>
                          </a>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[var(--secondary-text,var(--secondary))]">
                            <GitPullRequest className="w-3 h-3" />
                            <span>#{sourceNum}</span>
                          </span>
                        ))}
                    </div>
                  </div>
                </div>
              </React.Fragment>
            );
          })}
      </div>
    </aside>
  );
};
