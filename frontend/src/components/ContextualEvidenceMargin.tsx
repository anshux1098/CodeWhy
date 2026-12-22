import React, { useState } from 'react';
import type { Citation, WhoToAsk } from '../types';
import {
  Quote,
  ExternalLink,
  Copy,
  CheckCheck,
  UserCheck,
  AlertTriangle,
  FileSearch,
  BookOpen,
  GitPullRequest,
  GitCommitHorizontal,
  FileCode2,
  Scale,
  MessageSquareText,
  X,
  AlertCircle,
} from 'lucide-react';

interface ContextualEvidenceMarginProps {
  citations: Citation[];
  evidenceGaps: string[];
  whoToAsk: WhoToAsk[];
  selectedCitationId: string | null;
  onSelectCitation: (citationId: string | null) => void;
  onOpenDecision?: (decisionId: string) => void;
}

interface SourceBadgeMeta {
  label: string;
  style: React.CSSProperties;
  Icon: React.ComponentType<{ className?: string }>;
}

function getSourceMeta(sourceType?: string): SourceBadgeMeta {
  const normalized = (sourceType || '').toLowerCase();
  if (normalized.includes('pull') || normalized === 'pr' || normalized.includes('review')) {
    return {
      label: 'PR',
      style: {
        backgroundColor: 'var(--primary-soft)',
        color: 'var(--primary-text)',
        borderColor: 'color-mix(in srgb, var(--primary) 34%, transparent)',
      },
      Icon: GitPullRequest,
    };
  }
  if (normalized.includes('commit') || normalized.includes('git')) {
    return {
      label: 'Commit',
      style: {
        backgroundColor: 'var(--secondary-soft)',
        color: 'var(--secondary-text)',
        borderColor: 'color-mix(in srgb, var(--secondary) 36%, transparent)',
      },
      Icon: GitCommitHorizontal,
    };
  }
  if (normalized.includes('decision') || normalized.includes('adr')) {
    return {
      label: 'Decision',
      style: {
        backgroundColor: 'var(--emerald-soft)',
        color: 'var(--emerald-text)',
        borderColor: 'var(--emerald-border)',
      },
      Icon: Scale,
    };
  }
  if (normalized.includes('issue') || normalized.includes('comment') || normalized.includes('discussion')) {
    return {
      label: 'Issue',
      style: {
        backgroundColor: 'var(--amber-soft)',
        color: 'var(--amber-text)',
        borderColor: 'var(--amber-border)',
      },
      Icon: MessageSquareText,
    };
  }
  if (normalized.includes('file') || normalized.includes('doc') || normalized.includes('code')) {
    return {
      label: 'File',
      style: {
        backgroundColor: 'var(--surface-hover)',
        color: 'var(--text-muted)',
        borderColor: 'var(--border)',
      },
      Icon: FileCode2,
    };
  }
  return {
    label: sourceType ? sourceType.slice(0, 10) : 'Source',
    style: {
      backgroundColor: 'var(--surface-hover)',
      color: 'var(--text-muted)',
      borderColor: 'var(--border)',
    },
    Icon: Quote,
  };
}

function extractSourceIdentifier(url?: string, fallback?: string): string | null {
  if (!url) return fallback || null;
  const prMatch = url.match(/\/pull\/(\d+)/i);
  if (prMatch) return `#${prMatch[1]}`;
  const issueMatch = url.match(/\/issues\/(\d+)/i);
  if (issueMatch) return `#${issueMatch[1]}`;
  const commitMatch = url.match(/\/commit\/([0-9a-f]{7,40})/i);
  if (commitMatch) return commitMatch[1].slice(0, 7);
  return fallback || null;
}

function formatCitationDate(ts?: string | null): string | null {
  if (!ts) return null;
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export const ContextualEvidenceMargin: React.FC<ContextualEvidenceMarginProps> = ({
  citations,
  evidenceGaps,
  whoToAsk,
  selectedCitationId,
  onSelectCitation,
  onOpenDecision,
}) => {
  const [copyState, setCopyState] = useState<{ id: string; status: 'copied' | 'failed' } | null>(null);

  const handleCopyQuote = async (c: Citation) => {
    let status: 'copied' | 'failed' = 'copied';
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      const ref = c.source_url ? ` — ${c.source_url}` : '';
      await navigator.clipboard.writeText(`"${c.quote}"${ref}`);
    } catch {
      status = 'failed';
    }
    setCopyState({ id: c.id, status });
    window.setTimeout(() => {
      setCopyState((prev) => (prev?.id === c.id ? null : prev));
    }, 2000);
  };

  return (
    <div
      className="flex flex-col h-full w-full overflow-y-auto"
      style={{ backgroundColor: 'color-mix(in srgb, var(--surface) 58%, transparent)' }}
    >
      {/* Sticky Archival Header */}
      <div
        className="px-4 py-3.5 border-b border-[var(--border)] sticky top-0 z-10 backdrop-blur-xl"
        style={{ backgroundColor: 'var(--surface-glass)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-7 h-7 rounded-md border flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--primary-soft)',
                color: 'var(--primary-text)',
                borderColor: 'color-mix(in srgb, var(--primary) 34%, transparent)',
              }}
            >
              <BookOpen className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <h2
                className="text-xs font-semibold tracking-tight text-[var(--text)] truncate"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Verbatim Proof Sheet
              </h2>
              <p className="text-[11px] font-mono text-[var(--text-subtle)] tabular-nums truncate">
                {citations.length} verified {citations.length === 1 ? 'quote' : 'quotes'}
                {evidenceGaps.length > 0 ? ` · ${evidenceGaps.length} ${evidenceGaps.length === 1 ? 'gap' : 'gaps'}` : ''}
              </p>
            </div>
          </div>

          {selectedCitationId && (
            <button
              type="button"
              onClick={() => onSelectCitation(null)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono border transition-colors cursor-pointer shrink-0 hover:bg-[var(--surface-hover)]"
              style={{
                backgroundColor: 'var(--primary-soft)',
                color: 'var(--primary-text)',
                borderColor: 'color-mix(in srgb, var(--primary) 34%, transparent)',
              }}
              aria-label="Clear focused citation"
            >
              <X className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      <div className="p-4 space-y-6">
        {/* Verified Quotes Section */}
        <section className="space-y-3" aria-label="Verified evidence quotes">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
            <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--text-subtle)] font-semibold flex items-center gap-1.5">
              <Quote className="w-3 h-3 text-[var(--primary)]" />
              Source Excerpts
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--surface-lowest)] text-[var(--text-muted)] border border-[var(--border)] tabular-nums">
              {String(citations.length).padStart(2, '0')}
            </span>
          </div>

          {citations.length === 0 ? (
            <div className="p-5 rounded-xl bg-[var(--surface)] border border-dashed border-[var(--border)] text-center space-y-2">
              <div className="w-9 h-9 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] flex items-center justify-center mx-auto text-[var(--text-subtle)]">
                <FileSearch className="w-4 h-4" />
              </div>
              <p className="text-xs font-medium text-[var(--text-muted)]">
                No direct citations verified
              </p>
              <p className="text-[11px] text-[var(--text-subtle)] leading-relaxed">
                Character-verified quotes appear here when a response is backed by source records.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {citations.map((c, index) => {
                const isSelected = selectedCitationId === c.id;
                const badge = getSourceMeta(c.source_type);
                const BadgeIcon = badge.Icon;
                const refToken = extractSourceIdentifier(c.source_url);
                const formattedDate = formatCitationDate(c.timestamp);
                const currentCopy = copyState?.id === c.id ? copyState.status : 'idle';

                return (
                  <article
                    key={c.id}
                    id={`receipt-${c.id}`}
                    data-selected={isSelected ? 'true' : 'false'}
                    onClick={() => onSelectCitation(isSelected ? null : c.id)}
                    className="group rounded-xl p-3.5 transition-all duration-150 cursor-pointer border text-left"
                    style={{
                      backgroundColor: isSelected ? 'var(--surface-raised)' : 'var(--surface)',
                      borderColor: isSelected ? 'var(--primary)' : 'var(--border)',
                      boxShadow: isSelected
                        ? '0 0 0 1px var(--primary), 0 10px 28px color-mix(in srgb, var(--primary) 18%, transparent)'
                        : 'none',
                    }}
                  >
                    {/* Header: Dedicated Focus Toggle + Source Stamp + Ref ID + Actions */}
                    <div className="flex items-start justify-between gap-2 mb-2.5">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectCitation(isSelected ? null : c.id);
                          }}
                          aria-pressed={isSelected}
                          aria-label={isSelected ? `Unfocus citation ${index + 1}` : `Focus citation ${index + 1}`}
                          className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded text-[10px] font-mono font-bold tabular-nums border cursor-pointer transition-colors"
                          style={
                            isSelected
                              ? {
                                  backgroundColor: 'var(--primary)',
                                  color: 'var(--accent-contrast)',
                                  borderColor: 'var(--primary)',
                                }
                              : {
                                  backgroundColor: 'var(--surface-lowest)',
                                  color: 'var(--primary-text)',
                                  borderColor: 'var(--border)',
                                }
                          }
                        >
                          {index + 1}
                        </button>
                        <span
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold uppercase tracking-[0.04em] border"
                          style={badge.style}
                        >
                          <BadgeIcon className="w-2.5 h-2.5" />
                          <span>{badge.label}</span>
                        </span>
                        {refToken && (
                          <span className="text-[10px] font-mono text-[var(--text-muted)] bg-[var(--surface-lowest)] px-1.5 py-0.5 rounded border border-[var(--border)] tabular-nums">
                            {refToken}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopyQuote(c);
                          }}
                          className="text-[var(--text-subtle)] hover:text-[var(--text)] p-1 rounded-md hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                          title={
                            currentCopy === 'copied'
                              ? 'Copied quote'
                              : currentCopy === 'failed'
                              ? 'Copy failed'
                              : 'Copy quote'
                          }
                          aria-label={
                            currentCopy === 'copied'
                              ? 'Copied quote'
                              : currentCopy === 'failed'
                              ? 'Copy failed'
                              : `Copy quote ${c.id}`
                          }
                        >
                          {currentCopy === 'copied' ? (
                            <CheckCheck className="w-3.5 h-3.5 text-[var(--emerald)]" />
                          ) : currentCopy === 'failed' ? (
                            <AlertCircle className="w-3.5 h-3.5 text-[var(--rose)]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        {c.source_url && (
                          <a
                            href={c.source_url}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-[var(--text-subtle)] hover:text-[var(--text)] p-1 rounded-md hover:bg-[var(--surface-hover)] transition-colors"
                            title="Open original source"
                            aria-label={`Open original source for ${c.id}`}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Verbatim Quote with Copper/Vermilion Margin Rule */}
                    <blockquote
                      className="quote-text text-xs leading-[1.6] rounded-r-md pl-3 pr-2.5 py-2 border-l-2 transition-colors text-[var(--text)]"
                      style={{
                        backgroundColor: 'var(--surface-lowest)',
                        borderLeftColor: isSelected ? 'var(--primary)' : 'var(--secondary)',
                      }}
                    >
                      “{c.quote}”
                    </blockquote>

                    {/* Citation ID & Decision Link */}
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-mono text-[var(--text-subtle)]">
                      <span className="truncate max-w-[140px]" title={c.id}>
                        {c.id}
                      </span>
                      {c.decision_id && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenDecision?.(c.decision_id);
                          }}
                          className="inline-flex items-center gap-1 hover:underline cursor-pointer truncate max-w-[160px]"
                          style={{ color: 'var(--primary-text)' }}
                          title={`Open governing decision ${c.decision_id}`}
                        >
                          <Scale className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{c.decision_id}</span>
                        </button>
                      )}
                    </div>

                    {/* Author & Timestamp Stamp Footer */}
                    <div className="mt-2 pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[10px] font-mono text-[var(--text-subtle)]">
                      <span className="truncate text-[var(--text-muted)]">
                        {c.author ? `@${c.author}` : 'Unattributed source'}
                      </span>
                      {formattedDate && (
                        <span className="tabular-nums shrink-0">{formattedDate}</span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Evidence Gaps Section */}
        {evidenceGaps.length > 0 && (
          <section className="space-y-2.5" aria-label="Evidence gaps">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--amber-text)] font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                Evidence Gaps
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--amber-soft)] text-[var(--amber-text)] border border-[var(--amber-border)] tabular-nums">
                {String(evidenceGaps.length).padStart(2, '0')}
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-[var(--amber-soft)] border border-[var(--amber-border)] space-y-2">
              <p className="text-[11px] font-medium text-[var(--amber-text)]">
                Missing historical records
              </p>
              <ul className="space-y-1.5 text-xs text-[var(--text-muted)]">
                {evidenceGaps.map((gap, i) => (
                  <li key={`${i}-${gap.slice(0, 24)}`} className="flex items-start gap-2">
                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--amber)] shrink-0" />
                    <span className="leading-relaxed">{gap}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* Who to Ask — ONLY when returned by backend */}
        {whoToAsk && whoToAsk.length > 0 && (
          <section className="space-y-2.5" aria-label="Contributors to ask">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <span
                className="text-[10px] font-mono uppercase tracking-[0.14em] font-semibold flex items-center gap-1.5"
                style={{ color: 'var(--secondary-text)' }}
              >
                <UserCheck className="w-3.5 h-3.5" />
                Who to Ask
              </span>
              <span
                className="text-[10px] font-mono px-1.5 py-0.5 rounded border tabular-nums"
                style={{
                  backgroundColor: 'var(--secondary-soft)',
                  color: 'var(--secondary-text)',
                  borderColor: 'color-mix(in srgb, var(--secondary) 36%, transparent)',
                }}
              >
                {String(whoToAsk.length).padStart(2, '0')}
              </span>
            </div>
            <div className="rounded-xl bg-[var(--surface)] border border-[var(--border)] divide-y divide-[var(--border-subtle)] overflow-hidden">
              {whoToAsk.map((person) => (
                <div
                  key={`${person.login}-${person.reason}`}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs hover:bg-[var(--surface-raised)] transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-6 h-6 rounded-full border flex items-center justify-center font-mono font-bold text-[10px] shrink-0"
                      style={{
                        backgroundColor: 'var(--primary-soft)',
                        color: 'var(--primary-text)',
                        borderColor: 'color-mix(in srgb, var(--primary) 34%, transparent)',
                      }}
                    >
                      {person.login.charAt(0).toUpperCase()}
                    </div>
                    <span className="font-mono font-medium text-[var(--text)] truncate">
                      @{person.login}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[var(--surface-lowest)] text-[var(--text-muted)] border border-[var(--border)] capitalize">
                      {person.reason.replace(/_/g, ' ')}
                    </span>
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{
                        backgroundColor: person.active ? 'var(--secondary)' : 'var(--text-subtle)',
                        opacity: person.active ? 1 : 0.4,
                        boxShadow: person.active ? '0 0 8px var(--secondary)' : 'none',
                      }}
                      title={person.active ? 'Active contributor' : 'Inactive'}
                      aria-label={person.active ? 'Active contributor' : 'Inactive contributor'}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
