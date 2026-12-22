import React from 'react';
import type { Decision } from '../types';
import {
  Check,
  ArrowRight,
  X,
  HelpCircle,
  ExternalLink,
  Clock,
  GitPullRequest,
  GitCommit,
  MessageSquare,
  FileText,
  AlertCircle,
  Calendar,
  GitMerge,
} from 'lucide-react';

interface DecisionCardProps {
  decision: Decision;
  onNavigateToDecision?: (decisionId: string) => void;
  isSelected?: boolean;
}

function formatDecisionDate(value?: string | null): string {
  if (!value) return 'date unknown';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'date unknown';
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function renderSourceIcon(type: string) {
  switch (type) {
    case 'Commit':
      return <GitCommit className="w-3.5 h-3.5 text-[var(--secondary-text,var(--secondary))]" />;
    case 'Issue':
      return <MessageSquare className="w-3.5 h-3.5 text-[var(--secondary-text,var(--secondary))]" />;
    case 'Document':
      return <FileText className="w-3.5 h-3.5 text-[var(--secondary-text,var(--secondary))]" />;
    default:
      return <GitPullRequest className="w-3.5 h-3.5 text-[var(--primary-text,var(--primary))]" />;
  }
}

export const DecisionCard: React.FC<DecisionCardProps> = ({
  decision,
  onNavigateToDecision,
  isSelected = false,
}) => {
  const {
    state,
    summary,
    rationale,
    source,
    recorded_at,
    effective_at,
    ended_at,
    supersedes,
    superseded_by,
    rule,
  } = decision;

  const getStateConfig = () => {
    switch (state) {
      case 'ACTIVE':
        return {
          cardClass: 'status-card-active',
          badgeClass: 'status-badge-active',
          accentColor: 'var(--emerald, var(--evidence-emerald))',
          icon: <Check className="w-3 h-3 stroke-[2.5] status-icon-active" />,
          label: 'Active',
          summaryClass: 'text-[var(--text)] font-semibold',
          rationaleClass: 'text-[var(--text-muted)]',
        };
      case 'SUPERSEDED':
        return {
          cardClass: 'status-card-superseded opacity-85 hover:opacity-100',
          badgeClass: 'status-badge-superseded',
          accentColor: 'var(--slate, var(--text-subtle))',
          icon: <ArrowRight className="w-3 h-3 status-icon-superseded" />,
          label: 'Superseded',
          summaryClass: 'text-[var(--text-muted)] font-medium line-through',
          rationaleClass: 'text-[var(--text-subtle)]',
        };
      case 'REJECTED':
        return {
          cardClass: 'status-card-rejected',
          badgeClass: 'status-badge-rejected',
          accentColor: 'var(--rose, var(--refusal-rose))',
          icon: <X className="w-3 h-3 stroke-[2.5] status-icon-rejected" />,
          label: 'Rejected',
          summaryClass: 'text-[var(--text)] font-semibold',
          rationaleClass: 'text-[var(--text-muted)]',
        };
      case 'UNRESOLVED':
        return {
          cardClass: 'status-card-unresolved',
          badgeClass: 'status-badge-unresolved',
          accentColor: 'var(--amber, var(--rationale-amber))',
          icon: <HelpCircle className="w-3 h-3 status-icon-unresolved" />,
          label: 'Needs Review',
          summaryClass: 'text-[var(--text)] font-semibold',
          rationaleClass: 'text-[var(--text-muted)]',
        };
      default:
        return {
          cardClass: 'bg-[var(--surface)] border border-[var(--border)]',
          badgeClass: 'bg-[var(--surface-raised)] text-[var(--text-muted)] border border-[var(--border)]',
          accentColor: 'var(--secondary)',
          icon: <AlertCircle className="w-3 h-3" />,
          label: state,
          summaryClass: 'text-[var(--text)] font-semibold',
          rationaleClass: 'text-[var(--text-muted)]',
        };
    }
  };

  const config = getStateConfig();

  return (
    <article
      className={`group relative overflow-hidden rounded-xl border p-4 sm:p-5 pl-5 sm:pl-6 transition-all duration-200 hover:-translate-y-0.5 ${config.cardClass} ${
        isSelected ? 'ring-2 ring-[var(--primary)]' : ''
      }`}
      style={{
        boxShadow: isSelected
          ? '0 0 0 1px var(--primary), 0 12px 32px color-mix(in srgb, var(--primary) 18%, transparent)'
          : undefined,
      }}
    >
      {/* Left-edge semantic specimen rule */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-3.5 bottom-3.5 w-[3px] rounded-r-full transition-opacity duration-200 opacity-85 group-hover:opacity-100"
        style={{ backgroundColor: config.accentColor }}
      />

      {/* Top Metadata Row: Status Pill, Specimen ID Stamp, Rule, Source Chip */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-[0.08em] border ${config.badgeClass}`}
          >
            {config.icon}
            <span>{config.label}</span>
          </span>

          <span className="px-2 py-0.5 rounded-md bg-[var(--surface-lowest)] border border-[var(--border)] text-[11px] font-mono text-[var(--text-subtle)] tabular-nums tracking-tight">
            {decision.id}
          </span>

          {rule && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--surface-lowest)] border border-[var(--border)] text-[10px] font-mono text-[var(--secondary-text,var(--secondary))]">
              <GitMerge className="w-3 h-3 shrink-0" />
              <span>{rule}</span>
            </span>
          )}
        </div>

        {/* Source Reference Stamp */}
        {source && (
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--surface-lowest)] border border-[var(--border)] text-[11px] font-mono text-[var(--text-muted)] shrink-0">
            {renderSourceIcon(source.type)}
            <span>{source.type}</span>
            {source.number != null && (
              <span className="text-[var(--text)] font-medium tabular-nums">#{source.number}</span>
            )}
            {source.url && (
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="ml-0.5 text-[var(--primary-text,var(--primary))] hover:text-[var(--text)] transition-colors"
                title="View original discussion"
                aria-label="View original discussion"
              >
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}
      </div>

      {/* Decision Summary Title */}
      <h4
        className={`text-sm sm:text-[15px] leading-snug tracking-tight mb-1.5 ${config.summaryClass}`}
        style={{
          fontFamily: 'var(--font-display)',
          textDecorationColor:
            state === 'SUPERSEDED'
              ? 'color-mix(in srgb, var(--slate, var(--text-subtle)) 60%, transparent)'
              : undefined,
        }}
      >
        {summary}
      </h4>

      {/* Compact Rationale Snippet */}
      {rationale && (
        <p className={`text-xs sm:text-[13px] leading-relaxed line-clamp-3 mb-3 ${config.rationaleClass}`}>
          {rationale}
        </p>
      )}

      {/* Supersedes lineage chips */}
      {supersedes && supersedes.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
          <span className="text-[var(--text-subtle)]">Supersedes:</span>
          {supersedes.map((oldId) =>
            onNavigateToDecision ? (
              <button
                key={oldId}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigateToDecision(oldId);
                }}
                className="px-2 py-0.5 rounded-md bg-[var(--surface-lowest)] text-[var(--secondary-text,var(--secondary))] border border-[var(--border)] hover:border-[var(--border-strong)] hover:text-[var(--text)] transition-colors cursor-pointer"
                title="View earlier decision"
              >
                {oldId}
              </button>
            ) : (
              <span
                key={oldId}
                className="px-2 py-0.5 rounded-md bg-[var(--surface-lowest)] text-[var(--secondary-text,var(--secondary))] border border-[var(--border)]"
              >
                {oldId}
              </span>
            ),
          )}
        </div>
      )}

      {/* SUPERSEDED: Explicit link to replacement */}
      {state === 'SUPERSEDED' && superseded_by && superseded_by.length > 0 && (
        <div className="mt-3 p-2.5 rounded-lg bg-[var(--surface-lowest)] border border-[var(--border)] flex flex-wrap items-center gap-2 text-xs font-mono">
          <span className="text-[var(--text-muted)] font-medium inline-flex items-center gap-1.5">
            <ArrowRight className="w-3.5 h-3.5 text-[var(--primary-text,var(--primary))]" />
            <span>Superseded by:</span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {superseded_by.map((repId) => (
              <button
                key={repId}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigateToDecision?.(repId);
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--surface-raised)] text-[var(--text)] border border-[var(--border)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                title="View superseding decision"
              >
                <span>{repId}</span>
                <ArrowRight className="w-3 h-3 text-[var(--primary-text,var(--primary))]" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Metadata Timestamps Footer */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-mono text-[var(--text-subtle)] mt-3.5 pt-2.5 border-t border-[var(--border-subtle,var(--border))] tabular-nums">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="w-3 h-3 text-[var(--secondary-text,var(--secondary))]" />
          <span>Effective: {formatDecisionDate(effective_at)}</span>
        </span>
        {recorded_at && (
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="w-3 h-3 text-[var(--text-subtle)]" />
            <span>Recorded: {formatDecisionDate(recorded_at)}</span>
          </span>
        )}
        {ended_at && (
          <span className="inline-flex items-center gap-1.5 text-[var(--rose-text,var(--refusal-rose))]">
            <Clock className="w-3 h-3" />
            <span>Ended: {formatDecisionDate(ended_at)}</span>
          </span>
        )}
      </div>
    </article>
  );
};
