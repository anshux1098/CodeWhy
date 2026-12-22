import React, { useEffect, useRef, useState } from 'react';
import type { DecisionDetail, DecisionState } from '../types';
import { fetchDecisionDetail } from '../services/api';
import {
  X,
  Check,
  ArrowRight,
  ArrowUpRight,
  ArrowDownRight,
  HelpCircle,
  ExternalLink,
  Calendar,
  Clock,
  GitPullRequest,
  AlertCircle,
  Copy,
  CheckCheck,
  ShieldAlert,
  Tag,
  Users,
  GitCommit,
  MessageSquare,
  FileText,
  AlertTriangle,
  Layers,
  GitMerge,
} from 'lucide-react';

interface DecisionDrawerProps {
  decisionId: string | null;
  onClose: () => void;
  onSelectDecision?: (decisionId: string) => void;
  onSelectCitation?: (citationId: string) => void;
  linkedEntities?: string[];
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) => !element.hasAttribute('disabled') && element.getAttribute('aria-hidden') !== 'true',
  );
}

function formatDrawerDate(value?: string | null): string {
  if (!value) return 'date unknown';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'date unknown';
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function entityLabel(ent: string): string {
  const colon = ent.lastIndexOf(':');
  return colon >= 0 && colon < ent.length - 1 ? ent.slice(colon + 1) : ent;
}

function getStateAccent(state: DecisionState) {
  switch (state) {
    case 'ACTIVE':
      return { color: 'var(--emerald, var(--evidence-emerald))', label: 'Active' };
    case 'SUPERSEDED':
      return { color: 'var(--slate, var(--text-subtle))', label: 'Superseded' };
    case 'REJECTED':
      return { color: 'var(--rose, var(--refusal-rose))', label: 'Rejected' };
    case 'UNRESOLVED':
      return { color: 'var(--amber, var(--rationale-amber))', label: 'Needs Review' };
  }
}

export const DecisionDrawer: React.FC<DecisionDrawerProps> = ({
  decisionId,
  onClose,
  onSelectDecision,
  onSelectCitation,
  linkedEntities,
}) => {
  const [fetchState, setFetchState] = useState<{
    decisionId: string | null;
    detail: DecisionDetail | null;
    error: string | null;
  }>({ decisionId: null, detail: null, error: null });
  const [copyRecord, setCopyRecord] = useState<{
    decisionId: string | null;
    status: 'idle' | 'copied' | 'failed';
  }>({ decisionId: null, status: 'idle' });
  const [idCopyRecord, setIdCopyRecord] = useState<{
    decisionId: string | null;
    status: 'idle' | 'copied';
  }>({ decisionId: null, status: 'idle' });
  const [citationRecord, setCitationRecord] = useState<{
    decisionId: string | null;
    message: string | null;
  }>({ decisionId: null, message: null });
  const copyTimerRef = useRef<number | null>(null);
  const idCopyTimerRef = useRef<number | null>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const isOpen = Boolean(decisionId);

  // Derive current state keyed by decisionId so stale decisions never flash on change or failure.
  const isCurrent = Boolean(decisionId) && fetchState.decisionId === decisionId;
  const detail = isCurrent ? fetchState.detail : null;
  const error = isCurrent ? fetchState.error : null;
  const isLoading = Boolean(decisionId) && !isCurrent;
  const copyState = copyRecord.decisionId === decisionId ? copyRecord.status : 'idle';
  const idCopyState = idCopyRecord.decisionId === decisionId ? idCopyRecord.status : 'idle';
  const citationFeedback = citationRecord.decisionId === decisionId ? citationRecord.message : null;

  // Keep the latest onClose without re-running the fetch effect on parent renders.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const drawer = drawerRef.current;
    if (drawer) {
      const focusable = getFocusableElements(drawer);
      (focusable[0] ?? drawer).focus();
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;

      const node = drawerRef.current;
      if (!node) return;

      const focusable = getFocusableElements(node);
      if (focusable.length === 0) {
        event.preventDefault();
        node.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && (active === first || !node.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !node.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus();
      }
    };
  }, [isOpen]);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (idCopyTimerRef.current !== null) {
        window.clearTimeout(idCopyTimerRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    if (!decisionId) return;

    let isMounted = true;
    const requestedId = decisionId;

    fetchDecisionDetail(requestedId)
      .then((data) => {
        if (isMounted) {
          setFetchState({ decisionId: requestedId, detail: data, error: null });
        }
      })
      .catch((err) => {
        if (isMounted) {
          setFetchState({
            decisionId: requestedId,
            detail: null,
            error: err?.message || 'Failed to load decision detail',
          });
        }
      });

    return () => {
      isMounted = false;
    };
  }, [decisionId]);

  if (!decisionId) return null;

  const handleCopy = async () => {
    if (!detail) return;
    const targetId = decisionId;
    const textToCopy = `Decision ${detail.id} (${detail.state}): ${detail.summary}\nRationale: ${detail.rationale || 'N/A'}`;
    let nextState: 'copied' | 'failed' = 'copied';
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(textToCopy);
    } catch {
      nextState = 'failed';
    }
    setCopyRecord({ decisionId: targetId, status: nextState });
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(
      () => setCopyRecord({ decisionId: targetId, status: 'idle' }),
      2500,
    );
  };

  const handleCopyId = async () => {
    const targetId = decisionId;
    try {
      if (!navigator.clipboard?.writeText) return;
      await navigator.clipboard.writeText(targetId);
      setIdCopyRecord({ decisionId: targetId, status: 'copied' });
      if (idCopyTimerRef.current !== null) {
        window.clearTimeout(idCopyTimerRef.current);
      }
      idCopyTimerRef.current = window.setTimeout(
        () => setIdCopyRecord({ decisionId: targetId, status: 'idle' }),
        1800,
      );
    } catch {
      // Silently ignore secondary ID copy failures
    }
  };

  const handleCitationClick = (citationId: string) => {
    if (onSelectCitation) {
      onSelectCitation(citationId);
      return;
    }
    setCitationRecord({
      decisionId,
      message:
        'This view has no citation receipt panel. Open the source link to inspect the original evidence.',
    });
  };

  const renderStateBadge = (state: DecisionState) => {
    switch (state) {
      case 'ACTIVE':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-[0.08em] border status-badge-active">
            <Check className="w-3 h-3 stroke-[2.5] status-icon-active" />
            Active
          </span>
        );
      case 'SUPERSEDED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-[0.08em] border status-badge-superseded">
            <ArrowRight className="w-3 h-3 status-icon-superseded" />
            Superseded
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-[0.08em] border status-badge-rejected">
            <X className="w-3 h-3 stroke-[2.5] status-icon-rejected" />
            Rejected
          </span>
        );
      case 'UNRESOLVED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-[0.08em] border status-badge-unresolved">
            <HelpCircle className="w-3 h-3 status-icon-unresolved" />
            Needs Review
          </span>
        );
    }
  };

  const renderSourceIcon = (type: string) => {
    switch (type) {
      case 'Commit':
        return <GitCommit className="w-4 h-4 text-[var(--secondary-text,var(--secondary))]" />;
      case 'Issue':
        return <MessageSquare className="w-4 h-4 text-[var(--secondary-text,var(--secondary))]" />;
      case 'Document':
        return <FileText className="w-4 h-4 text-[var(--secondary-text,var(--secondary))]" />;
      default:
        return <GitPullRequest className="w-4 h-4 text-[var(--primary-text,var(--primary))]" />;
    }
  };

  const authors = detail?.citations
    ? Array.from(new Set(detail.citations.map((c) => c.author).filter((a): a is string => Boolean(a))))
    : [];

  const hasSupersedes = Boolean(detail?.supersedes && detail.supersedes.length > 0);
  const hasSupersededBy = Boolean(detail?.superseded_by && detail.superseded_by.length > 0);
  const hasEvolutionLinks = hasSupersedes || hasSupersededBy;

  return (
    <div className="fixed inset-0 z-[70] overflow-hidden flex justify-end">
      {/* Dual-theme translucent veil (deep volcanic dim in Obsidian, warm gallery vellum in Paper) */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-0 backdrop-blur-md transition-opacity duration-200"
        style={{ backgroundColor: 'color-mix(in srgb, var(--canvas) 74%, transparent)' }}
      />

      {/* Museum-Grade Specimen Slide-Over Panel */}
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="decision-drawer-title"
        tabIndex={-1}
        className="relative z-10 flex flex-col w-full sm:max-w-xl h-full bg-[var(--canvas)] border-l border-[var(--border)] text-[var(--text)] focus:outline-none"
        style={{
          boxShadow:
            '-24px 0 64px color-mix(in srgb, var(--text) 10%, transparent), -1px 0 0 var(--border-strong)',
        }}
      >
        {/* Sticky Frosted Header */}
        <header
          className="sticky top-0 z-20 shrink-0 px-5 py-4 border-b border-[var(--border)] backdrop-blur-xl flex items-start justify-between gap-3"
          style={{ backgroundColor: 'var(--surface-glass, var(--surface))' }}
        >
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="mt-0.5 p-2 rounded-xl bg-[var(--surface-lowest)] text-[var(--primary-text,var(--primary))] border border-[var(--border-strong)] shrink-0"
              style={{
                boxShadow: '0 0 18px color-mix(in srgb, var(--primary) 18%, transparent)',
              }}
            >
              <Layers className="w-4 h-4" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="decision-drawer-title"
                  className="font-mono text-sm font-semibold text-[var(--text)] tracking-tight break-all"
                >
                  Decision {decisionId}
                </h2>
                {detail && renderStateBadge(detail.state)}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[var(--text-subtle)]">
                <span>Specimen Provenance Record</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={handleCopyId}
                  aria-label="Copy decision ID"
                  className="inline-flex items-center gap-1 text-[var(--secondary-text,var(--secondary))] hover:text-[var(--text)] transition-colors cursor-pointer"
                >
                  {idCopyState === 'copied' ? (
                    <>
                      <CheckCheck className="w-3 h-3 text-[var(--emerald-text,var(--evidence-emerald))]" />
                      <span className="text-[var(--emerald-text,var(--evidence-emerald))]">ID copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy ID</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span role="status" aria-live="polite" className="text-[11px] font-mono mr-0.5">
              {copyState === 'copied' && (
                <span className="text-[var(--emerald-text,var(--evidence-emerald))]">Copied</span>
              )}
              {copyState === 'failed' && (
                <span className="text-[var(--rose-text,var(--refusal-rose))]">Copy failed</span>
              )}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="p-2 rounded-lg bg-[var(--surface-lowest)] hover:bg-[var(--surface-hover)] text-[var(--text-muted)] hover:text-[var(--text)] border border-[var(--border)] hover:border-[var(--border-strong)] transition-all cursor-pointer"
              title={
                copyState === 'failed'
                  ? 'Copy failed — clipboard access was blocked'
                  : copyState === 'copied'
                    ? 'Decision summary copied'
                    : 'Copy decision summary'
              }
              aria-label={
                copyState === 'failed'
                  ? 'Copy failed'
                  : copyState === 'copied'
                    ? 'Decision summary copied'
                    : 'Copy decision summary'
              }
            >
              {copyState === 'copied' ? (
                <CheckCheck className="w-4 h-4 text-[var(--emerald-text,var(--evidence-emerald))]" />
              ) : copyState === 'failed' ? (
                <AlertCircle className="w-4 h-4 text-[var(--rose-text,var(--refusal-rose))]" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              title="Close drawer (Esc)"
              className="p-2 rounded-lg bg-[var(--surface-lowest)] hover:bg-[var(--surface-hover)] text-[var(--text-muted)] hover:text-[var(--text)] border border-[var(--border)] hover:border-[var(--border-strong)] transition-all cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-6">
          {/* Loading Skeleton */}
          {isLoading && (
            <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Loading decision record">
              <div className="p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-2.5">
                <div className="h-3 w-20 rounded bg-[var(--surface-hover)]" />
                <div className="h-5 w-11/12 rounded bg-[var(--surface-hover)]" />
                <div className="h-5 w-3/4 rounded bg-[var(--surface-hover)]" />
              </div>
              <div className="p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-2">
                <div className="h-3 w-24 rounded bg-[var(--surface-hover)]" />
                <div className="h-4 w-full rounded bg-[var(--surface-hover)]" />
                <div className="h-4 w-5/6 rounded bg-[var(--surface-hover)]" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="h-16 rounded-xl bg-[var(--surface)] border border-[var(--border)]" />
                <div className="h-16 rounded-xl bg-[var(--surface)] border border-[var(--border)]" />
              </div>
              <p className="text-center text-xs font-mono text-[var(--text-subtle)] pt-1">
                Loading decision record...
              </p>
            </div>
          )}

          {/* Error State */}
          {error && !isLoading && (
            <div
              className="p-4 rounded-2xl bg-[var(--surface)] border space-y-2"
              style={{ borderColor: 'color-mix(in srgb, var(--rose, var(--refusal-rose)) 45%, transparent)' }}
            >
              <div className="flex items-center gap-2 font-semibold text-sm text-[var(--rose-text,var(--refusal-rose))]">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Failed to load decision</span>
              </div>
              <p className="text-xs font-mono text-[var(--text-muted)] leading-relaxed">{error}</p>
            </div>
          )}

          {/* Specimen Detail Content */}
          {detail && !isLoading && (
            <>
              {/* Editorial Summary Hero */}
              <section
                aria-label="Summary"
                className="relative overflow-hidden rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 pl-6"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 top-4 bottom-4 w-[3px] rounded-r-full"
                  style={{ backgroundColor: getStateAccent(detail.state).color }}
                />
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h3 className="text-[10px] font-mono font-semibold uppercase tracking-[0.16em] text-[var(--text-subtle)]">
                    Decision Summary
                  </h3>
                  <span
                    className="text-xs italic text-[var(--primary-text,var(--primary))]"
                    style={{ fontFamily: 'var(--font-serif)' }}
                  >
                    {getStateAccent(detail.state).label} specimen
                  </span>
                </div>
                <p
                  className="text-base sm:text-[17px] font-semibold text-[var(--text)] leading-snug tracking-tight"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {detail.summary}
                </p>
              </section>

              {/* Editorial Pull-Quote Rationale */}
              <section className="space-y-2">
                <h3 className="text-[10px] font-mono font-semibold uppercase tracking-[0.16em] text-[var(--text-subtle)]">
                  Rationale
                </h3>
                {detail.rationale ? (
                  <blockquote
                    className="relative p-5 pl-6 rounded-xl bg-[var(--surface-lowest)] border border-[var(--border)] border-l-2 overflow-hidden"
                    style={{ borderLeftColor: 'var(--primary)' }}
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-2 left-2 text-6xl leading-none select-none opacity-25 text-[var(--primary)]"
                      style={{ fontFamily: 'var(--font-serif)' }}
                    >
                      “
                    </span>
                    <p
                      className="relative text-lg sm:text-[21px] italic text-[var(--text)] leading-snug tracking-tight"
                      style={{ fontFamily: 'var(--font-serif)' }}
                    >
                      {detail.rationale}
                    </p>
                  </blockquote>
                ) : (
                  <div className="p-4 rounded-xl bg-[var(--surface)] border border-dashed border-[var(--border)] text-xs text-[var(--text-subtle)] italic">
                    No explicit quoted rationale recorded in the source artifact.
                  </div>
                )}
              </section>

              {/* Metadata Specimen Grid */}
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-1.5">
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--text-subtle)] block">
                    Source Artifact
                  </span>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-semibold text-[var(--text)] inline-flex items-center gap-2 min-w-0 truncate">
                      {renderSourceIcon(detail.source.type)}
                      <span className="truncate">
                        {detail.source.type}
                        {detail.source.number != null ? ` #${detail.source.number}` : ''}
                      </span>
                    </span>
                    {detail.source.url && (
                      <a
                        href={detail.source.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--surface-lowest)] border border-[var(--border)] text-[11px] font-mono text-[var(--primary-text,var(--primary))] hover:text-[var(--text)] hover:border-[var(--border-strong)] transition-colors shrink-0"
                        title="Open Source Link"
                      >
                        <span>Open</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-1.5">
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--text-subtle)] block">
                    Supersession Rule
                  </span>
                  <div className="text-xs font-mono font-semibold text-[var(--secondary-text,var(--secondary))] flex items-center gap-2 truncate">
                    <GitMerge className="w-4 h-4 text-[var(--primary-text,var(--primary))] shrink-0" />
                    <span className="truncate">{detail.rule ? detail.rule : 'Direct ingest'}</span>
                  </div>
                </div>
              </section>

              {/* Temporal Timeline */}
              <section className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-2.5">
                <span className="text-[10px] font-mono font-semibold uppercase tracking-[0.16em] text-[var(--text-subtle)] block">
                  Temporal Timeline
                </span>
                <div className="divide-y divide-[var(--border-subtle,var(--border))] text-xs font-mono tabular-nums">
                  <div className="flex items-center justify-between py-2 first:pt-0">
                    <span className="text-[var(--text-muted)] inline-flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-[var(--emerald-text,var(--evidence-emerald))]" />
                      <span>Effective</span>
                    </span>
                    <span className="text-[var(--text)] font-medium">
                      {formatDrawerDate(detail.effective_at)}
                    </span>
                  </div>
                  {detail.recorded_at && (
                    <div className="flex items-center justify-between py-2">
                      <span className="text-[var(--text-muted)] inline-flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-[var(--secondary-text,var(--secondary))]" />
                        <span>Recorded</span>
                      </span>
                      <span className="text-[var(--text)]">
                        {formatDrawerDate(detail.recorded_at)}
                      </span>
                    </div>
                  )}
                  {detail.ended_at && (
                    <div className="flex items-center justify-between py-2 last:pb-0">
                      <span className="text-[var(--text-muted)] inline-flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-[var(--rose-text,var(--refusal-rose))]" />
                        <span>Ended</span>
                      </span>
                      <span className="text-[var(--rose-text,var(--refusal-rose))] font-medium">
                        {formatDrawerDate(detail.ended_at)}
                      </span>
                    </div>
                  )}
                </div>
              </section>

              {/* Supersession Evolution Diagram */}
              <section className="space-y-3">
                <h3 className="text-[10px] font-mono font-semibold uppercase tracking-[0.16em] text-[var(--text-subtle)] flex items-center gap-1.5">
                  <GitMerge className="w-3.5 h-3.5 text-[var(--primary-text,var(--primary))]" />
                  <span>Supersession Evolution</span>
                </h3>

                <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[11px] font-mono text-[var(--text-muted)] flex items-start gap-2.5 leading-relaxed">
                  <AlertTriangle className="w-3.5 h-3.5 text-[var(--primary-text,var(--primary))] shrink-0 mt-0.5" />
                  <span>
                    Supersession is corroborated by actual state and lineage rules rather than timestamps alone.
                  </span>
                </div>

                {hasEvolutionLinks ? (
                  <div className="relative pl-5 space-y-2.5">
                    {/* Hairline copper -> verdigris evolution connector */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-[7px] top-3 bottom-3 w-px"
                      style={{
                        background:
                          'linear-gradient(180deg, var(--secondary) 0%, var(--primary) 100%)',
                        opacity: 0.55,
                      }}
                    />

                    {/* Earlier / Parent decisions */}
                    {hasSupersedes && (
                      <div className="relative p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-mono space-y-2">
                        <span
                          aria-hidden="true"
                          className="absolute -left-[17px] top-4 w-2 h-2 rounded-full bg-[var(--secondary)] ring-4 ring-[var(--canvas)]"
                        />
                        <div className="flex items-center gap-1.5 text-[var(--text-muted)]">
                          <ArrowUpRight className="w-3.5 h-3.5 text-[var(--secondary-text,var(--secondary))]" />
                          <span>Supersedes:</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {detail.supersedes.map((id) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => onSelectDecision?.(id)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--surface-lowest)] hover:bg-[var(--surface-hover)] text-[var(--text)] border border-[var(--border)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                            >
                              <span>{id}</span>
                              <ArrowRight className="w-3 h-3 text-[var(--secondary-text,var(--secondary))]" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Current Specimen Anchor Node */}
                    <div
                      className="relative px-3.5 py-2.5 rounded-xl border text-xs font-mono flex items-center justify-between gap-2"
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--primary) 8%, var(--surface))',
                        borderColor: 'var(--border-strong)',
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className="absolute -left-[18px] top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[var(--primary)] ring-4 ring-[var(--canvas)]"
                        style={{
                          boxShadow: '0 0 10px color-mix(in srgb, var(--primary) 55%, transparent)',
                        }}
                      />
                      <span className="text-[var(--text)] font-semibold">{detail.id}</span>
                      <span className="text-[10px] uppercase tracking-[0.12em] text-[var(--primary-text,var(--primary))]">
                        Current specimen
                      </span>
                    </div>

                    {/* Replacement / Child decisions */}
                    {hasSupersededBy && (
                      <div className="relative p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border-strong)] text-xs font-mono space-y-2">
                        <span
                          aria-hidden="true"
                          className="absolute -left-[17px] top-4 w-2 h-2 rounded-full bg-[var(--primary)] ring-4 ring-[var(--canvas)]"
                        />
                        <div className="flex items-center gap-1.5 text-[var(--text-muted)]">
                          <ArrowDownRight className="w-3.5 h-3.5 text-[var(--primary-text,var(--primary))]" />
                          <span>Superseded by:</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {detail.superseded_by.map((id) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => onSelectDecision?.(id)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--surface-raised)] hover:bg-[var(--surface-hover)] text-[var(--text)] border border-[var(--border-strong)] transition-colors cursor-pointer"
                            >
                              <span>{id}</span>
                              <ArrowRight className="w-3 h-3 text-[var(--primary-text,var(--primary))]" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] font-mono text-[var(--text-subtle)] px-1">
                    No recorded parent or replacement decisions in this lineage chain.
                  </p>
                )}
              </section>

              {/* Direct Verified Evidence Quotes */}
              {detail.citations && detail.citations.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="text-[10px] font-mono font-semibold uppercase tracking-[0.16em] text-[var(--text-subtle)] flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[var(--emerald-text,var(--evidence-emerald))]" />
                    <span>Direct Verified Evidence ({detail.citations.length})</span>
                  </h3>

                  {citationFeedback && (
                    <div
                      role="status"
                      className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2.5 text-[11px] font-mono text-[var(--text-muted)] leading-relaxed"
                    >
                      {citationFeedback}
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {detail.citations.map((c) => (
                      <div
                        key={c.id}
                        data-testid={`decision-citation-${c.id}`}
                        role={onSelectCitation ? 'button' : undefined}
                        tabIndex={onSelectCitation ? 0 : undefined}
                        onClick={() => handleCitationClick(c.id)}
                        onKeyDown={
                          onSelectCitation
                            ? (event) => {
                                if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
                                  event.preventDefault();
                                  handleCitationClick(c.id);
                                }
                              }
                            : undefined
                        }
                        className="group p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--border-strong)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-subtle)] mb-2">
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--surface-lowest)] border border-[var(--border)] text-[var(--primary-text,var(--primary))] font-semibold">
                            {c.source_type}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-[var(--text-muted)]">
                              {c.author ? `@${c.author}` : 'Anonymous'}
                            </span>
                            {c.timestamp && (
                              <span className="tabular-nums">{formatDrawerDate(c.timestamp)}</span>
                            )}
                          </div>
                        </div>

                        <p
                          className="text-xs sm:text-[13px] text-[var(--text)] leading-relaxed border-l-2 pl-3 py-0.5"
                          style={{ borderLeftColor: 'var(--primary)' }}
                        >
                          "{c.quote}"
                        </p>

                        {c.source_url && (
                          <div className="mt-2.5 flex justify-end">
                            <a
                              href={c.source_url}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--secondary-text,var(--secondary))] hover:text-[var(--text)] hover:underline transition-colors"
                            >
                              <span>View Source</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Affected Files / Linked Code Entities */}
              {linkedEntities && linkedEntities.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-[10px] font-mono font-semibold uppercase tracking-[0.16em] text-[var(--text-subtle)] flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-[var(--primary-text,var(--primary))]" />
                    <span>Linked Code Entities ({linkedEntities.length})</span>
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {linkedEntities.map((ent) => (
                      <span
                        key={ent}
                        title={ent}
                        className="px-2.5 py-1 rounded-lg bg-[var(--surface-lowest)] border border-[var(--border)] text-[var(--secondary-text,var(--secondary))] font-mono text-xs"
                      >
                        {entityLabel(ent)}
                      </span>
                    ))}
                  </div>
                </section>
              )}

              {/* Recorded Authors / Contributors */}
              {authors.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-[10px] font-mono font-semibold uppercase tracking-[0.16em] text-[var(--text-subtle)] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[var(--secondary-text,var(--secondary))]" />
                    <span>Recorded Authors ({authors.length})</span>
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {authors.map((author) => (
                      <span
                        key={author}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--surface-lowest)] border border-[var(--border)] text-xs font-mono text-[var(--text)]"
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: 'var(--emerald, var(--evidence-emerald))' }}
                        />
                        @{author}
                      </span>
                    ))}
                  </div>
                </section>
              )}

              {/* Evidence Gaps */}
              {detail.evidence_gaps && detail.evidence_gaps.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-[10px] font-mono font-semibold uppercase tracking-[0.16em] text-[var(--amber-text,var(--rationale-amber))] flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Evidence Gaps ({detail.evidence_gaps.length})</span>
                  </h3>
                  <ul
                    className="space-y-1.5 bg-[var(--surface)] border p-3.5 rounded-xl text-xs text-[var(--amber-text,var(--rationale-amber))] font-mono leading-relaxed"
                    style={{ borderColor: 'color-mix(in srgb, var(--amber, var(--rationale-amber)) 35%, transparent)' }}
                  >
                    {detail.evidence_gaps.map((gap, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span aria-hidden="true" className="mt-0.5">•</span>
                        <span>{gap}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
