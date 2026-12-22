import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import type {
  Repository,
  AskResponse,
  DecisionState,
} from '../types';
import {
  askQuestion,
  fetchSuggestedPrompts,
  runHallucinationDuel,
  GROUNDED_DEMO_QUESTIONS,
  type GroundedQuestion,
  type HallucinationDuelResponse,
} from '../services/api';
import { ContextualEvidenceMargin } from './ContextualEvidenceMargin';
import { DecisionDrawer } from './DecisionDrawer';
import {
  Send,
  Search,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Quote,
  Loader2,
  Copy,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  GitBranch,
  HelpCircle,
  XCircle,
  ArrowRight,
  Sparkles,
  AlertCircle,
  Swords,
  Link2,
  History,
  Scale,
  RotateCcw,
  Zap,
  Calendar,
} from 'lucide-react';

interface IntelligenceWorkspaceProps {
  selectedRepo: Repository | null;
  onQuestionAnswered: (question: string, response: AskResponse) => void;
  initialQuestion?: string;
}

const CAPABILITY_CARDS = [
  {
    index: '01',
    title: 'Provenance',
    description: 'Trace any file or config key back to the commits, PRs, and reviews that introduced it.',
    Icon: History,
    accentStyle: {
      color: 'var(--primary-text)',
      backgroundColor: 'var(--primary-soft)',
      borderColor: 'color-mix(in srgb, var(--primary) 34%, transparent)',
    },
  },
  {
    index: '02',
    title: 'Past Reverts',
    description: 'Surface reverted changes and superseding patches before you repeat a known mistake.',
    Icon: RotateCcw,
    accentStyle: {
      color: 'var(--amber-text)',
      backgroundColor: 'var(--amber-soft)',
      borderColor: 'var(--amber-border)',
    },
  },
  {
    index: '03',
    title: 'Active Decisions',
    description: 'Distinguish live architectural rules from superseded, rejected, or unresolved proposals.',
    Icon: Scale,
    accentStyle: {
      color: 'var(--emerald-text)',
      backgroundColor: 'var(--emerald-soft)',
      borderColor: 'var(--emerald-border)',
    },
  },
  {
    index: '04',
    title: 'Evidence Quotes',
    description: 'Verify every answer against verbatim source excerpts — or refuse honestly when unbacked.',
    Icon: Quote,
    accentStyle: {
      color: 'var(--secondary-text)',
      backgroundColor: 'var(--secondary-soft)',
      borderColor: 'color-mix(in srgb, var(--secondary) 36%, transparent)',
    },
  },
];

function formatDecisionDate(dateStr?: string | null): string {
  if (!dateStr) return 'date unknown';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return 'date unknown';
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function getDecisionStateClasses(state: DecisionState): { badge: string; dot: string } {
  switch (state) {
    case 'ACTIVE':
      return { badge: 'status-badge-active', dot: 'status-dot-active' };
    case 'SUPERSEDED':
      return { badge: 'status-badge-superseded', dot: 'status-dot-superseded' };
    case 'REJECTED':
      return { badge: 'status-badge-rejected', dot: 'status-dot-rejected' };
    case 'UNRESOLVED':
    default:
      return { badge: 'status-badge-unresolved', dot: 'status-dot-unresolved' };
  }
}

export const IntelligenceWorkspace: React.FC<IntelligenceWorkspaceProps> = ({
  selectedRepo,
  onQuestionAnswered,
  initialQuestion,
}) => {
  const [question, setQuestion] = useState(initialQuestion || '');
  const [entityId, setEntityId] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [response, setResponse] = useState<AskResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedDecisionId, setSelectedDecisionId] = useState<string | null>(null);
  const [selectedCitationId, setSelectedCitationId] = useState<string | null>(null);
  const [showConfidenceSignals, setShowConfidenceSignals] = useState(false);
  const [copiedAnswer, setCopiedAnswer] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [copiedPermalink, setCopiedPermalink] = useState(false);
  const [isSuggestionsExpanded, setIsSuggestionsExpanded] = useState(false);
  const [answerLatencyMs, setAnswerLatencyMs] = useState<number | null>(null);
  const [duelResult, setDuelResult] = useState<HallucinationDuelResponse | null>(null);
  const [isDuelLoading, setIsDuelLoading] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const answerScrollRef = useRef<HTMLDivElement>(null);
  const requestSeq = useRef(0);
  const inFlightRef = useRef(false);
  const repoId = selectedRepo?.id || '';
  const repoIdRef = useRef(repoId);

  useEffect(() => {
    repoIdRef.current = repoId;
  }, [repoId]);

  // Switching repositories invalidates every displayed or pending answer.
  useEffect(() => {
    requestSeq.current += 1;
    inFlightRef.current = false;
    setIsLoading(false);
    setResponse(null);
    setError(null);
    setValidationError(null);
    setEntityId('');
    setSelectedDecisionId(null);
    setSelectedCitationId(null);
    setAnswerLatencyMs(null);
    setDuelResult(null);
  }, [repoId]);

  const isDemoRepo = selectedRepo?.fixture ?? false;
  const staticQuestions = useMemo(
    () => (repoId ? GROUNDED_DEMO_QUESTIONS[repoId] || [] : []),
    [repoId],
  );
  const hasStaticQuestions = staticQuestions.length > 0;
  const [dynamicQuestions, setDynamicQuestions] = useState<GroundedQuestion[]>([]);

  useEffect(() => {
    let cancelled = false;
    if (!repoId || hasStaticQuestions) {
      return () => {
        cancelled = true;
      };
    }
    fetchSuggestedPrompts(repoId, 6).then((items) => {
      if (!cancelled) {
        setDynamicQuestions(items);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [repoId, hasStaticQuestions]);

  const groundedQuestions = hasStaticQuestions ? staticQuestions : dynamicQuestions;

  const handleAsk = useCallback(async (qText?: string, entId?: string) => {
    const qToAsk = (qText ?? question).trim();
    if (!qToAsk) return;
    if (qToAsk.length < 3) {
      setValidationError('Enter at least 3 characters to investigate.');
      return;
    }
    if (!repoId) {
      setError('Please select a repository to investigate.');
      return;
    }
    if (inFlightRef.current) return;

    setValidationError(null);
    const seq = requestSeq.current + 1;
    requestSeq.current = seq;
    const requestRepoId = repoId;
    const entityIdToSend = (entId !== undefined ? entId : entityId).trim() || undefined;
    inFlightRef.current = true;

    setIsLoading(true);
    setError(null);
    setSelectedCitationId(null);
    const t0 = performance.now();

    try {
      const res = await askQuestion(requestRepoId, {
        question: qToAsk,
        entity_id: entityIdToSend,
      });
      // Drop the answer if another request started or the repository changed.
      if (seq !== requestSeq.current || requestRepoId !== repoIdRef.current) return;
      setAnswerLatencyMs(Math.round(performance.now() - t0));
      setResponse(res);
      setQuestion(qToAsk);
      onQuestionAnswered(qToAsk, res);
    } catch (err: unknown) {
      if (seq !== requestSeq.current || requestRepoId !== repoIdRef.current) return;
      const message = err instanceof Error ? err.message : 'Failed to query the decision archeology engine';
      setError(message);
      setResponse(null);
    } finally {
      if (seq === requestSeq.current) {
        inFlightRef.current = false;
        setIsLoading(false);
      }
    }
  }, [question, repoId, entityId, onQuestionAnswered]);

  useEffect(() => {
    if (initialQuestion && initialQuestion.trim()) {
      setQuestion(initialQuestion);
      void handleAsk(initialQuestion);
    }
    // Only auto-run when initialQuestion prop itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuestion]);

  useEffect(() => {
    if (response || error) {
      if (typeof answerScrollRef.current?.scrollTo === 'function') {
        answerScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  }, [response, error]);

  const handleCopyAnswer = async () => {
    if (!response?.answer) return;
    let nextState: 'copied' | 'failed' = 'copied';
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(response.answer);
    } catch {
      nextState = 'failed';
    }
    setCopiedAnswer(nextState);
    window.setTimeout(() => setCopiedAnswer('idle'), 2500);
  };

  const handleCopyPermalink = async () => {
    if (!repoId || !question.trim()) return;
    const url = new URL(window.location.href);
    url.searchParams.set('repo', repoId);
    url.searchParams.set('q', question.trim());
    if (activeCitations[0]?.id) {
      url.searchParams.set('receipt', activeCitations[0].id);
    }
    try {
      await navigator.clipboard?.writeText(url.toString());
      setCopiedPermalink(true);
      window.setTimeout(() => setCopiedPermalink(false), 2500);
    } catch {
      // Clipboard blocked; leave state unchanged
    }
  };

  const handleRunDuel = async () => {
    const qToAsk = question.trim() || (groundedQuestions[0]?.question ?? 'Why was this module configured this way?');
    if (!repoId || isDuelLoading) return;
    setQuestion(qToAsk);
    setIsDuelLoading(true);
    try {
      const res = await runHallucinationDuel(repoId, qToAsk, entityId.trim() || undefined);
      setDuelResult(res);
    } catch {
      // Ignore if endpoint unavailable in static mock
    } finally {
      setIsDuelLoading(false);
    }
  };

  const handleSelectCitation = (citId: string | null) => {
    setSelectedCitationId(citId);
    if (citId) {
      const elem = document.getElementById(`receipt-${citId}`);
      if (elem && typeof elem.scrollIntoView === 'function') {
        elem.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  };

  const activeCitations = response?.citations || [];
  const activeEvidenceGaps = response?.evidence_gaps || [];
  const activeWhoToAsk = response?.who_to_ask || [];
  const activeDecisions = response?.decisions || [];

  const renderCopyButton = () => (
    <button
      type="button"
      onClick={handleCopyAnswer}
      className="px-2.5 py-1 rounded-md bg-[var(--surface-lowest)] hover:bg-[var(--surface-hover)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors flex items-center gap-1.5 text-xs font-mono cursor-pointer"
      title={copiedAnswer === 'failed' ? 'Copy failed — clipboard access was blocked' : 'Copy answer text'}
      aria-label={copiedAnswer === 'failed' ? 'Copy failed' : 'Copy answer text'}
    >
      {copiedAnswer === 'copied' ? (
        <CheckCheck className="w-3.5 h-3.5 text-[var(--emerald)]" />
      ) : copiedAnswer === 'failed' ? (
        <AlertCircle className="w-3.5 h-3.5 text-[var(--rose)]" />
      ) : (
        <Copy className="w-3.5 h-3.5" />
      )}
      <span aria-live="polite">
        {copiedAnswer === 'copied' ? 'Copied' : copiedAnswer === 'failed' ? 'Copy failed' : 'Copy'}
      </span>
    </button>
  );

  const renderAnswerWithCitations = (answerText: string) => {
    if (!activeCitations || activeCitations.length === 0) {
      return (
        <p className="prose-answer max-w-[68ch] text-[var(--text)] text-[15px] leading-[1.75]">
          {answerText}
        </p>
      );
    }

    return (
      <div className="space-y-4">
        <p className="prose-answer max-w-[68ch] text-[var(--text)] text-[15px] leading-[1.75]">
          {answerText}
        </p>
        <div className="pt-1 flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-mono text-[var(--text-subtle)] uppercase tracking-[0.14em] mr-0.5">
            Citations
          </span>
          {activeCitations.map((c, index) => {
            const isSelected = selectedCitationId === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelectCitation(isSelected ? null : c.id)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono font-medium transition-all cursor-pointer border"
                style={
                  isSelected
                    ? {
                        backgroundColor: 'var(--primary)',
                        color: 'var(--accent-contrast)',
                        borderColor: 'var(--primary)',
                        boxShadow: '0 0 18px color-mix(in srgb, var(--primary) 35%, transparent)',
                      }
                    : {
                        backgroundColor: 'var(--surface-lowest)',
                        color: 'var(--primary-text)',
                        borderColor: 'var(--border)',
                      }
                }
                title={`View receipt: ${c.quote.slice(0, 60)}...`}
                aria-pressed={isSelected}
              >
                <Quote className="w-3 h-3 shrink-0" />
                <span>[{index + 1}] {c.id}</span>
                {c.author && <span className="text-[10px] opacity-75">@{c.author}</span>}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const showEvidencePanel = Boolean(response) || activeCitations.length > 0 || activeEvidenceGaps.length > 0;
  const trimmedQuestion = question.trim();
  const isTooShort = trimmedQuestion.length > 0 && trimmedQuestion.length < 3;

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] w-full bg-transparent">
      {/* Hairline Archival Context Strip */}
      <div
        className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-2.5 border-b border-[var(--border)] backdrop-blur-xl"
        style={{ backgroundColor: 'var(--surface-glass)' }}
      >
        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--text-subtle)]">
            Research Desk
          </span>
          <span className="font-mono text-xs font-semibold text-[var(--text)] bg-[var(--surface-lowest)] px-2.5 py-1 rounded-md border border-[var(--border)] inline-flex items-center gap-1.5 max-w-full truncate">
            <GitBranch className="w-3.5 h-3.5 text-[var(--secondary)] shrink-0" />
            <span className="truncate">{selectedRepo?.name || repoId || 'No repository selected'}</span>
          </span>
          {isDemoRepo && (
            <span
              className="text-[10px] font-mono uppercase tracking-[0.12em] px-2 py-0.5 rounded border"
              style={{
                backgroundColor: 'var(--primary-soft)',
                color: 'var(--primary-text)',
                borderColor: 'color-mix(in srgb, var(--primary) 34%, transparent)',
              }}
            >
              fixture
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {selectedRepo?.counts && (
            <div className="hidden md:flex items-center gap-1.5 text-[11px] font-mono text-[var(--text-subtle)] tabular-nums">
              <span className="px-2 py-0.5 rounded bg-[var(--surface-lowest)] border border-[var(--border)]">
                <span className="text-[var(--text)] font-semibold">{selectedRepo.counts.decisions}</span> decisions
              </span>
              <span className="px-2 py-0.5 rounded bg-[var(--surface-lowest)] border border-[var(--border)]">
                <span className="text-[var(--text)] font-semibold">{selectedRepo.counts.entities}</span> entities
              </span>
            </div>
          )}
          {selectedRepo?.last_rebuilt_at && (
            <span className="text-[11px] font-mono text-[var(--text-subtle)] bg-[var(--surface-lowest)] px-2.5 py-1 rounded-md border border-[var(--border)] tabular-nums inline-flex items-center gap-1.5">
              <Calendar className="w-3 h-3 text-[var(--text-subtle)]" />
              Rebuilt {new Date(selectedRepo.last_rebuilt_at).toLocaleDateString()}
            </span>
          )}
        </div>
      </div>

      {/* Main Research Surface + Sticky Verbatim Proof Margin */}
      <div
        ref={answerScrollRef}
        className="flex-1 min-h-0 overflow-y-auto flex flex-col lg:flex-row"
      >
        <section
          aria-label="Investigation results"
          className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6"
        >
          {/* Reduced-Motion Loading Skeleton */}
          {isLoading && (
            <div
              role="status"
              aria-live="polite"
              className="max-w-4xl mx-auto dev-card rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-6 sm:p-8 space-y-5"
            >
              <div className="flex items-center gap-3">
                <div
                  className="w-9 h-9 rounded-lg border flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--primary-soft)',
                    color: 'var(--primary-text)',
                    borderColor: 'color-mix(in srgb, var(--primary) 34%, transparent)',
                  }}
                >
                  <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />
                </div>
                <div>
                  <h3
                    className="text-sm font-semibold text-[var(--text)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Querying Decision Graph &amp; Verifying Quotes…
                  </h3>
                  <p className="text-xs font-mono text-[var(--text-subtle)] mt-0.5">
                    Resolving entities, validating verbatim citations, scoring provenance.
                  </p>
                </div>
              </div>

              <div className="space-y-4 pt-3 border-t border-[var(--border)]">
                <div className="flex items-center gap-2">
                  <div className="h-6 w-36 rounded bg-[var(--surface-raised)] animate-pulse motion-reduce:animate-none" />
                  <div className="h-6 w-28 rounded bg-[var(--surface-raised)] animate-pulse motion-reduce:animate-none" />
                </div>
                <div className="space-y-2.5 max-w-[68ch]">
                  <div className="h-4 w-full rounded bg-[var(--surface-raised)] animate-pulse motion-reduce:animate-none" />
                  <div className="h-4 w-11/12 rounded bg-[var(--surface-raised)] animate-pulse motion-reduce:animate-none" />
                  <div className="h-4 w-4/5 rounded bg-[var(--surface-raised)] animate-pulse motion-reduce:animate-none" />
                  <div className="h-4 w-3/5 rounded bg-[var(--surface-raised)] animate-pulse motion-reduce:animate-none" />
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <div className="h-7 w-28 rounded bg-[var(--surface-raised)] animate-pulse motion-reduce:animate-none" />
                  <div className="h-7 w-32 rounded bg-[var(--surface-raised)] animate-pulse motion-reduce:animate-none" />
                </div>
              </div>
            </div>
          )}

          {/* Actionable Error Banner */}
          {error && (
            <div
              data-testid="backend-error-state"
              role="alert"
              className="max-w-4xl mx-auto dev-card rounded-2xl bg-[var(--rose-soft)] border border-[var(--rose-border)] p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-[var(--surface-lowest)] border border-[var(--rose-border)] flex items-center justify-center shrink-0 text-[var(--rose-text)]">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div className="min-w-0 space-y-1 flex-1">
                  <h3 className="text-sm font-semibold text-[var(--rose-text)]">
                    Investigation Request Failed
                  </h3>
                  <p className="text-xs font-mono text-[var(--text)] break-words">
                    {error}
                  </p>
                  <p className="text-xs text-[var(--text-muted)] pt-0.5">
                    Verify the CodeWhy API is running and reachable, then retry your query.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 pl-12">
                <button
                  type="button"
                  onClick={() => handleAsk()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-opacity hover:opacity-90 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--primary)',
                    color: 'var(--accent-contrast)',
                  }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            </div>
          )}

          {/* Editorial Research Desk Empty State */}
          {!isLoading && !error && !response && !duelResult && (
            <div className="max-w-4xl mx-auto py-4 sm:py-8 space-y-8">
              <div className="relative overflow-hidden rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-8 sm:p-12 text-center space-y-4">
                {/* Ambient warm copper/teal strata wash */}
                <div
                  className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-52 rounded-full blur-3xl opacity-25"
                  style={{
                    background: 'linear-gradient(120deg, var(--primary) 0%, var(--secondary) 100%)',
                  }}
                />
                <p
                  className="relative text-base sm:text-lg italic text-[var(--primary-text)] tracking-wide"
                  style={{ fontFamily: 'var(--font-serif)' }}
                >
                  Ask the repository why.
                </p>
                <h3
                  className="relative text-3xl sm:text-4xl lg:text-[42px] font-normal tracking-[-0.02em] leading-[1.08] text-[var(--text)]"
                  style={{ fontFamily: 'var(--font-serif)' }}
                >
                  Decision Investigation Console
                </h3>
                <p className="relative max-w-[58ch] mx-auto text-sm text-[var(--text-muted)] leading-relaxed">
                  Reconstruct why code exists, which past patches were reverted, and which rule still governs a module — anchored in verbatim source receipts.
                </p>
              </div>

              {/* Hairline Architectural Proof Grid */}
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--text-subtle)]">
                    What CodeWhy Can Prove
                  </p>
                  <p className="text-[10px] font-mono text-[var(--text-subtle)]">
                    01 — 04
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
                  {CAPABILITY_CARDS.map(({ index, title, description, Icon, accentStyle }, i) => {
                    const isRight = i % 2 === 1;
                    const isBottom = i >= 2;
                    return (
                      <div
                        key={title}
                        className={`p-5 sm:p-6 flex flex-col gap-3 transition-colors hover:bg-[var(--surface-raised)] ${
                          isRight ? 'sm:border-l border-[var(--border)]' : ''
                        } ${isBottom ? 'border-t border-[var(--border)]' : i === 1 ? 'border-t sm:border-t-0 border-[var(--border)]' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span
                            className="text-2xl leading-none text-[var(--text-subtle)] tabular-nums"
                            style={{ fontFamily: 'var(--font-serif)' }}
                          >
                            {index}
                          </span>
                          <div
                            className="w-8 h-8 rounded-md border flex items-center justify-center shrink-0"
                            style={accentStyle}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <h4
                            className="text-sm font-semibold text-[var(--text)]"
                            style={{ fontFamily: 'var(--font-display)' }}
                          >
                            {title}
                          </h4>
                          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                            {description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Poster-Grade Hallucination Duel */}
          {duelResult && (
            <div className="max-w-4xl mx-auto rounded-2xl bg-[var(--surface)] border border-[var(--border-strong)] overflow-hidden">
              <div
                className="px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)]"
                style={{ backgroundColor: 'var(--surface-raised)' }}
              >
                <div className="flex items-start gap-3">
                  <div
                    className="w-9 h-9 rounded-lg border flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'var(--primary-soft)',
                      color: 'var(--primary-text)',
                      borderColor: 'color-mix(in srgb, var(--primary) 34%, transparent)',
                    }}
                  >
                    <Swords className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--primary-text)]">
                      Side-by-Side Comparison
                    </p>
                    <h3
                      className="text-xl leading-tight text-[var(--text)]"
                      style={{ fontFamily: 'var(--font-serif)' }}
                    >
                      Unverified Guess <em className="text-[var(--text-subtle)]">vs.</em> Verified Proof
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">{duelResult.verdict}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDuelResult(null)}
                  className="text-xs font-mono text-[var(--text-muted)] hover:text-[var(--text)] px-3 py-1.5 rounded-md bg-[var(--surface-lowest)] border border-[var(--border)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                >
                  Close Duel
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--border)]">
                {/* Left: Unverified Guess */}
                <div className="p-5 sm:p-6 space-y-4 bg-[var(--surface-lowest)]">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--rose-border)]">
                    <div>
                      <span
                        className="text-lg italic text-[var(--rose-text)] block leading-none"
                        style={{ fontFamily: 'var(--font-serif)' }}
                      >
                        Unverified Guess
                      </span>
                      <span className="text-[10px] font-mono text-[var(--text-subtle)] mt-1 block">
                        {duelResult.plain_llm.model_label}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-[var(--rose-soft)] text-[var(--rose-text)] border border-[var(--rose-border)] text-[10px] font-mono tabular-nums">
                      {duelResult.plain_llm.unverified_claims_count} unverified
                    </span>
                  </div>
                  <div className="space-y-3">
                    {duelResult.plain_llm.claims.map((c) => (
                      <div
                        key={c.id}
                        className="p-3.5 rounded-lg bg-[var(--surface)] border border-[var(--rose-border)] text-xs space-y-1.5"
                      >
                        <p className="text-[var(--text)] leading-relaxed">{c.text}</p>
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[var(--rose-text)]">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          {c.flag}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right: Verified Proof (Verdigris Teal) */}
                <div className="p-5 sm:p-6 space-y-4 bg-[var(--surface)]">
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b"
                    style={{ borderBottomColor: 'color-mix(in srgb, var(--secondary) 40%, transparent)' }}
                  >
                    <div>
                      <span
                        className="text-lg italic block leading-none"
                        style={{ fontFamily: 'var(--font-serif)', color: 'var(--secondary-text)' }}
                      >
                        Verified Proof
                      </span>
                      <span className="text-[10px] font-mono text-[var(--text-subtle)] mt-1 block">
                        {duelResult.codewhy.model_label}
                      </span>
                    </div>
                    <span
                      className="px-2 py-0.5 rounded border text-[10px] font-mono"
                      style={{
                        backgroundColor: 'var(--secondary-soft)',
                        color: 'var(--secondary-text)',
                        borderColor: 'color-mix(in srgb, var(--secondary) 40%, transparent)',
                      }}
                    >
                      {duelResult.codewhy.gate_summary}
                    </span>
                  </div>
                  {duelResult.codewhy.answer && (
                    <p className="text-xs text-[var(--text)] leading-[1.65] bg-[var(--surface-lowest)] p-3.5 rounded-lg border border-[var(--border)]">
                      {duelResult.codewhy.answer}
                    </p>
                  )}
                  {duelResult.codewhy.citations.map((cit) => (
                    <div
                      key={cit.id}
                      className="p-3.5 rounded-lg bg-[var(--surface-lowest)] border-l-2 border border-[var(--border)] text-xs space-y-1.5"
                      style={{ borderLeftColor: 'var(--secondary)' }}
                    >
                      <p
                        className="font-mono text-[10px] inline-flex items-center gap-1"
                        style={{ color: 'var(--secondary-text)' }}
                      >
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        Verified quote ({cit.id})
                      </p>
                      <p className="text-[var(--text-muted)] italic leading-relaxed">“{cit.quote}”</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Synthesis Brief View */}
          {!isLoading && response && (
            <div className="max-w-4xl mx-auto space-y-5">
              {/* Telemetry & Actions Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-mono">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[var(--text-muted)]">
                  <span
                    className="inline-flex items-center gap-1.5 font-semibold"
                    style={{ color: 'var(--primary-text)' }}
                  >
                    <Zap className="w-3.5 h-3.5 text-[var(--primary)]" />
                    Verification
                  </span>
                  {answerLatencyMs !== null && (
                    <>
                      <span className="text-[var(--border-strong)]">·</span>
                      <span className="tabular-nums">{answerLatencyMs}ms</span>
                    </>
                  )}
                  <span className="text-[var(--border-strong)]">·</span>
                  <span
                    className={
                      response.outcome === 'refusal'
                        ? 'text-[var(--text-muted)]'
                        : response.outcome === 'partial'
                        ? 'text-[var(--amber-text)]'
                        : 'text-[var(--secondary-text)]'
                    }
                  >
                    {response.outcome === 'refusal'
                      ? `Refused at gate (${response.reason_code || 'no_decision_path'})`
                      : `${activeCitations.length} verbatim ${activeCitations.length === 1 ? 'quote' : 'quotes'} verified`}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyPermalink}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--surface-lowest)] hover:bg-[var(--surface-hover)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                  >
                    {copiedPermalink ? (
                      <CheckCheck className="w-3.5 h-3.5 text-[var(--emerald)]" />
                    ) : (
                      <Link2 className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedPermalink ? 'Link Copied' : 'Share Receipt'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRunDuel}
                    disabled={isDuelLoading}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-medium transition-colors cursor-pointer disabled:opacity-50 hover:bg-[var(--surface-hover)]"
                    style={{
                      backgroundColor: 'var(--primary-soft)',
                      color: 'var(--primary-text)',
                      borderColor: 'color-mix(in srgb, var(--primary) 34%, transparent)',
                    }}
                  >
                    <Swords className="w-3.5 h-3.5" />
                    <span>{isDuelLoading ? 'Running…' : 'Hallucination Duel'}</span>
                  </button>
                </div>
              </div>

              {/* Full Verified Answer */}
              {response.outcome === 'full' && (
                <article
                  className="dev-card rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden"
                  style={{ borderTopWidth: '2px', borderTopColor: 'var(--emerald)' }}
                >
                  <div className="px-6 py-4 border-b border-[var(--border)] bg-[var(--emerald-soft)] flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-mono font-semibold bg-[var(--surface-lowest)] text-[var(--emerald-text)] border border-[var(--emerald-border)]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Full Verified Answer
                      </span>
                      {response.confidence && (
                        <span className="px-2.5 py-1 rounded text-xs font-mono font-medium bg-[var(--surface-lowest)] text-[var(--text-muted)] border border-[var(--border)] tabular-nums">
                          {Math.round(response.confidence.score * 100)}% {response.confidence.label} Confidence
                        </span>
                      )}
                    </div>
                    {renderCopyButton()}
                  </div>

                  <div className="p-6 space-y-5">
                    {response.entity && (
                      <div className="inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-md bg-[var(--surface-lowest)] border border-[var(--border)] text-xs font-mono">
                        <span className="text-[var(--secondary-text)] font-medium">{response.entity.type}</span>
                        <span className="text-[var(--text)] font-semibold">{response.entity.label}</span>
                        {response.entity.path && response.entity.path !== response.entity.label && (
                          <span className="text-[var(--text-subtle)]">{response.entity.path}</span>
                        )}
                        {typeof response.entity.decision_count === 'number' && (
                          <span className="text-[var(--text-muted)] tabular-nums">
                            · {response.entity.decision_count} governing {response.entity.decision_count === 1 ? 'decision' : 'decisions'}
                          </span>
                        )}
                      </div>
                    )}

                    {response.answer && renderAnswerWithCitations(response.answer)}

                    <div className="flex items-center gap-2 pt-3 border-t border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-subtle)]">
                      <span>Outcome:</span>
                      <span className="font-semibold uppercase text-[var(--emerald-text)]">{response.outcome}</span>
                    </div>
                  </div>
                </article>
              )}

              {/* Partial Answer */}
              {response.outcome === 'partial' && (
                <article
                  className="dev-card rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden"
                  style={{ borderTopWidth: '2px', borderTopColor: 'var(--amber)' }}
                >
                  <div className="px-6 py-4 border-b border-[var(--border)] bg-[var(--amber-soft)] flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-mono font-semibold bg-[var(--surface-lowest)] text-[var(--amber-text)] border border-[var(--amber-border)]">
                        <HelpCircle className="w-3.5 h-3.5" />
                        Partial Answer
                      </span>
                      {response.reason_code && (
                        <span className="px-2.5 py-1 rounded text-xs font-mono bg-[var(--surface-lowest)] text-[var(--amber-text)] border border-[var(--amber-border)]">
                          Code: {response.reason_code}
                        </span>
                      )}
                      {response.confidence && (
                        <span className="px-2.5 py-1 rounded text-xs font-mono text-[var(--text-muted)] bg-[var(--surface-lowest)] border border-[var(--border)] tabular-nums">
                          {Math.round(response.confidence.score * 100)}% {response.confidence.label}
                        </span>
                      )}
                    </div>
                    {renderCopyButton()}
                  </div>

                  <div className="p-6 space-y-5">
                    {response.answer && renderAnswerWithCitations(response.answer)}

                    <div className="p-4 rounded-xl bg-[var(--amber-soft)] border border-[var(--amber-border)] space-y-1">
                      <span className="text-xs font-mono font-semibold text-[var(--amber-text)] inline-flex items-center gap-1.5 uppercase tracking-wide">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {activeCitations.length === 0 ? 'Missing Verbatim Rationale' : 'Incomplete Historical Coverage'}
                      </span>
                      <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                        {activeCitations.length === 0
                          ? 'Code modifications were discovered, but no character-verified quote survived verification. Review evidence gaps in the margin.'
                          : 'Some supporting records were found, but the full decision chain is incomplete. Review evidence gaps in the margin.'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-subtle)]">
                      <span>Outcome:</span>
                      <span className="font-semibold uppercase text-[var(--amber-text)]">{response.outcome}</span>
                      {response.reason_code && (
                        <span className="text-[var(--text-muted)]">({response.reason_code})</span>
                      )}
                    </div>
                  </div>
                </article>
              )}

              {/* Honest Refusal */}
              {response.outcome === 'refusal' && response.reason_code !== 'ambiguous_entity' && (
                <article
                  className="dev-card rounded-2xl bg-[var(--surface)] border border-[var(--border-strong)] overflow-hidden"
                  style={{ borderTopWidth: '2px', borderTopColor: 'var(--primary)' }}
                >
                  <div className="px-6 py-4 border-b border-[var(--border)] bg-[var(--surface-raised)] flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-mono font-semibold bg-[var(--surface-lowest)] text-[var(--text)] border border-[var(--border-strong)]">
                        <XCircle className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                        Principled Refusal
                      </span>
                      {response.reason_code && (
                        <span className="px-2.5 py-1 rounded text-xs font-mono bg-[var(--surface-lowest)] text-[var(--text-muted)] border border-[var(--border)]">
                          Code: {response.reason_code}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-6 space-y-5">
                    {response.answer && (
                      <p className="max-w-[68ch] text-[var(--text)] text-[15px] leading-[1.75]">
                        {response.answer}
                      </p>
                    )}

                    <div className="p-4 rounded-xl bg-[var(--surface-lowest)] border border-[var(--border)] space-y-1.5">
                      <span
                        className="text-xs font-mono font-semibold inline-flex items-center gap-1.5"
                        style={{ color: 'var(--primary-text)' }}
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-[var(--primary)]" />
                        Refusal Guarantee
                      </span>
                      <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                        CodeWhy refused to answer because the repository history does not contain sufficient verified evidence. No speculative rationale was fabricated.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-subtle)]">
                      <span>Outcome:</span>
                      <span className="font-semibold uppercase text-[var(--text)]">{response.outcome}</span>
                      {response.reason_code && (
                        <span className="px-2 py-0.5 rounded bg-[var(--surface-lowest)] text-[var(--text-muted)] border border-[var(--border)]">
                          {response.reason_code}
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              )}

              {/* Ambiguous Entity Disambiguation */}
              {response.outcome === 'refusal' && response.reason_code === 'ambiguous_entity' && (
                <article className="dev-card rounded-2xl bg-[var(--surface)] border border-[var(--border-strong)] overflow-hidden">
                  <div
                    className="px-6 py-4 border-b border-[var(--border)] flex items-center gap-2"
                    style={{ backgroundColor: 'var(--primary-soft)' }}
                  >
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-mono font-semibold border"
                      style={{
                        backgroundColor: 'var(--surface-lowest)',
                        color: 'var(--primary-text)',
                        borderColor: 'color-mix(in srgb, var(--primary) 34%, transparent)',
                      }}
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Entity Ambiguity — Select Candidate
                    </span>
                  </div>

                  <div className="p-6 space-y-4">
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                      Multiple matching code entities were found in the knowledge graph. Select the exact target to continue:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {response.candidates.map((cand) => (
                        <button
                          key={cand.id}
                          type="button"
                          onClick={() => {
                            setEntityId(cand.id);
                            void handleAsk(`Why is ${cand.label} configured this way?`, cand.id);
                          }}
                          className="p-3.5 rounded-xl bg-[var(--surface-lowest)] border border-[var(--border)] hover:border-[var(--primary)] hover:bg-[var(--surface-raised)] text-left transition-all group cursor-pointer"
                        >
                          <div className="flex items-center justify-between text-[11px] font-mono text-[var(--secondary-text)] mb-1">
                            <span>{cand.type}</span>
                            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                          </div>
                          <div className="font-mono text-sm font-semibold text-[var(--text)] truncate">
                            {cand.label}
                          </div>
                          <div className="text-[11px] font-mono text-[var(--text-subtle)] mt-0.5 truncate">
                            {cand.id}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </article>
              )}

              {/* Governing Decisions Ledger */}
              {activeDecisions.length > 0 && (
                <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Scale className="w-4 h-4 text-[var(--primary)]" />
                      <h3
                        className="text-xs font-semibold uppercase tracking-[0.12em] font-mono text-[var(--text)]"
                      >
                        Governing Decisions
                      </h3>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--surface-lowest)] text-[var(--text-muted)] border border-[var(--border)] tabular-nums">
                      {activeDecisions.length}
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {activeDecisions.map((dec) => {
                      const stateCls = getDecisionStateClasses(dec.state);
                      return (
                        <button
                          key={dec.id}
                          type="button"
                          onClick={() => setSelectedDecisionId(dec.id)}
                          className="w-full px-5 py-3.5 text-left hover:bg-[var(--surface-raised)] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 cursor-pointer group"
                        >
                          <div className="min-w-0 space-y-1 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono font-semibold border ${stateCls.badge}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${stateCls.dot}`} />
                                {dec.state}
                              </span>
                              <span className="text-[11px] font-mono text-[var(--text-subtle)]">{dec.id}</span>
                              <span className="text-[11px] font-mono text-[var(--text-subtle)] tabular-nums">
                                · {formatDecisionDate(dec.effective_at)}
                              </span>
                            </div>
                            <p className="text-sm font-medium text-[var(--text)] leading-snug">
                              {dec.summary}
                            </p>
                            {dec.rationale && (
                              <p className="text-xs text-[var(--text-muted)] line-clamp-2 max-w-[68ch]">
                                {dec.rationale}
                              </p>
                            )}
                          </div>
                          <ArrowRight className="w-4 h-4 text-[var(--text-subtle)] group-hover:text-[var(--primary)] group-hover:translate-x-0.5 transition-all shrink-0 self-end sm:self-center" />
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Confidence Signals Inspector */}
              {response.confidence && (
                <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[var(--secondary)]" />
                      <span className="text-xs font-mono font-semibold uppercase tracking-[0.12em] text-[var(--text)]">
                        Confidence Signals
                      </span>
                      <span className="font-mono text-xs font-medium px-2.5 py-0.5 rounded bg-[var(--surface-lowest)] text-[var(--primary-text)] border border-[var(--border)] tabular-nums">
                        {Math.round(response.confidence.score * 100)}% · {response.confidence.label}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowConfidenceSignals((s) => !s)}
                      className="inline-flex items-center gap-1 text-xs font-mono text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                      aria-expanded={showConfidenceSignals}
                    >
                      <span>{showConfidenceSignals ? 'Hide signals' : 'Inspect signals'}</span>
                      {showConfidenceSignals ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  {showConfidenceSignals && response.confidence.signals && (
                    <div className="pt-3 border-t border-[var(--border)] grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono">
                      {Object.entries(response.confidence.signals).map(([key, val]) => {
                        const numeric = typeof val === 'number' ? val : Number(val);
                        const pct = Number.isFinite(numeric)
                          ? Math.max(0, Math.min(numeric <= 1 ? numeric * 100 : numeric, 100))
                          : 0;
                        return (
                          <div
                            key={key}
                            className="p-3 rounded-lg bg-[var(--surface-lowest)] border border-[var(--border)] space-y-2"
                          >
                            <span className="text-[10px] text-[var(--text-subtle)] uppercase tracking-wider block truncate">
                              {key.replace(/_/g, ' ')}
                            </span>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[var(--text)] tabular-nums">
                                {typeof val === 'number' ? (val <= 1.0 ? `${Math.round(val * 100)}%` : val) : String(val)}
                              </span>
                              <div className="flex-1 max-w-[72px] h-1.5 rounded-full bg-[var(--surface-raised)] overflow-hidden">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${pct}%`,
                                    background: 'linear-gradient(90deg, var(--primary) 0%, var(--secondary) 100%)',
                                  }}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </section>

        {/* Verbatim Proof Sheet Margin */}
        {showEvidencePanel && (
          <aside className="w-full lg:w-[24rem] xl:w-[26rem] shrink-0 border-t lg:border-t-0 lg:border-l border-[var(--border)] lg:max-h-full lg:overflow-y-auto">
            <ContextualEvidenceMargin
              citations={activeCitations}
              evidenceGaps={activeEvidenceGaps}
              whoToAsk={activeWhoToAsk}
              selectedCitationId={selectedCitationId}
              onSelectCitation={(id) => handleSelectCitation(id)}
              onOpenDecision={(id) => setSelectedDecisionId(id)}
            />
          </aside>
        )}
      </div>

      {/* Morphing Command Composer & Expandable Suggestions */}
      <div
        className="shrink-0 border-t border-[var(--border)] px-4 sm:px-6 py-3.5 z-20 backdrop-blur-xl"
        style={{ backgroundColor: 'var(--surface-glass)' }}
      >
        <div className="max-w-4xl mx-auto space-y-2.5">
          {/* Composer Row */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div
              className="flex-1 flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] transition-all focus-within:border-[var(--primary)]"
              style={{
                boxShadow: 'inset 0 1px 0 color-mix(in srgb, var(--text) 4%, transparent)',
              }}
            >
              <Search className="w-4 h-4 text-[var(--text-subtle)] shrink-0 pointer-events-none" />
              <input
                type="text"
                value={question}
                onChange={(e) => {
                  setQuestion(e.target.value);
                  if (validationError && e.target.value.trim().length >= 3) {
                    setValidationError(null);
                  }
                }}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || ((e.metaKey || e.ctrlKey) && e.key === 'Enter')) && !isLoading) {
                    e.preventDefault();
                    void handleAsk();
                  }
                }}
                placeholder="Ask why code is like this (e.g. Why was MAX_RETRIES changed?)"
                className="flex-1 min-w-0 pr-3 bg-transparent text-[var(--text)] placeholder:text-[var(--text-subtle)] text-xs sm:text-sm focus:outline-none"
                aria-invalid={isTooShort || Boolean(validationError)}
              />
              <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--surface-lowest)] border border-[var(--border)] text-[10px] font-mono text-[var(--text-subtle)] shrink-0">
                Enter ↵
              </kbd>
              <button
                type="button"
                onClick={() => handleAsk()}
                disabled={isLoading || trimmedQuestion.length < 3}
                className="px-3.5 py-1.5 rounded-lg font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity hover:opacity-90 cursor-pointer shrink-0"
                style={{
                  backgroundColor: 'var(--primary)',
                  color: 'var(--accent-contrast)',
                }}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none" />
                    <span>Querying…</span>
                  </>
                ) : (
                  <>
                    <span>Investigate</span>
                    <Send className="w-3 h-3" />
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={handleRunDuel}
              disabled={isLoading || isDuelLoading || !repoId}
              className="px-3.5 py-2.5 sm:py-2 rounded-xl border font-mono text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 hover:bg-[var(--surface-hover)]"
              style={{
                backgroundColor: 'var(--primary-soft)',
                color: 'var(--primary-text)',
                borderColor: 'color-mix(in srgb, var(--primary) 34%, transparent)',
              }}
              title="Run side-by-side Hallucination Duel (Plain LLM vs CodeWhy)"
            >
              <Swords className="w-3.5 h-3.5" />
              <span>{isDuelLoading ? 'Duel…' : 'Duel'}</span>
            </button>
          </div>

          {/* Inline Validation Feedback */}
          {(isTooShort || validationError) && (
            <p className="text-[11px] font-mono text-[var(--amber-text)] px-1 flex items-center gap-1.5" role="alert">
              <AlertCircle className="w-3 h-3 shrink-0" />
              <span>{validationError || 'Type at least 3 characters to submit an investigation.'}</span>
            </p>
          )}

          {/* Expandable Suggested Questions (Option B — collapsed by default, auto-closes on click) */}
          {groundedQuestions.length > 0 && (
            <div className="rounded-xl bg-[var(--surface-lowest)] border border-[var(--border)] overflow-hidden transition-all duration-200">
              <div className="px-3.5 py-2 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="w-5 h-5 rounded border flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'var(--primary-soft)',
                      color: 'var(--primary-text)',
                      borderColor: 'color-mix(in srgb, var(--primary) 34%, transparent)',
                    }}
                  >
                    <Sparkles className="w-3 h-3" />
                  </div>
                  <span className="text-xs font-semibold text-[var(--text)] truncate">
                    Try an example question
                  </span>
                  <span className="text-xs text-[var(--text-subtle)] hidden sm:inline truncate">
                    Explore verified prompts for this repository.
                  </span>
                </div>

                <button
                  type="button"
                  id="browse-suggestions-btn"
                  aria-expanded={isSuggestionsExpanded}
                  aria-controls="suggested-questions-panel"
                  onClick={() => setIsSuggestionsExpanded((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium hover:text-[var(--text)] transition-colors shrink-0 cursor-pointer"
                  style={{ color: 'var(--primary-text)' }}
                >
                  <span>Browse suggestions</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                      isSuggestionsExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              {isSuggestionsExpanded && (
                <div
                  id="suggested-questions-panel"
                  role="region"
                  aria-labelledby="browse-suggestions-btn"
                  className="border-t border-[var(--border)] p-3 bg-[var(--canvas)] grid grid-cols-1 sm:grid-cols-2 gap-2"
                >
                  {groundedQuestions.map((sq, idx) => (
                    <button
                      key={`${idx}-${sq.question.slice(0, 24)}`}
                      type="button"
                      onClick={() => {
                        setQuestion(sq.question);
                        setValidationError(null);
                        if (sq.entityId) setEntityId(sq.entityId);
                        setIsSuggestionsExpanded(false);
                      }}
                      disabled={isLoading}
                      className="group text-left px-3 py-2.5 rounded-lg bg-[var(--surface)] hover:bg-[var(--surface-raised)] border border-[var(--border)] hover:border-[var(--border-strong)] transition-all flex flex-col gap-1.5 cursor-pointer"
                    >
                      <span className="text-xs font-medium text-[var(--text)] leading-snug">
                        {sq.question}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-[var(--text-subtle)]">
                        <span className="truncate" style={{ color: 'var(--secondary-text)' }}>
                          {sq.label}
                        </span>
                        {sq.tag && (
                          <span
                            className="px-1.5 py-0.5 rounded border shrink-0"
                            style={
                              sq.outcomeType === 'refusal'
                                ? {
                                    backgroundColor: 'var(--surface-lowest)',
                                    color: 'var(--text-muted)',
                                    borderColor: 'var(--border)',
                                  }
                                : {
                                    backgroundColor: 'var(--primary-soft)',
                                    color: 'var(--primary-text)',
                                    borderColor: 'color-mix(in srgb, var(--primary) 34%, transparent)',
                                  }
                            }
                          >
                            {sq.tag}
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <DecisionDrawer
        decisionId={selectedDecisionId}
        onClose={() => setSelectedDecisionId(null)}
        onSelectDecision={(id) => setSelectedDecisionId(id)}
        onSelectCitation={(citId) => handleSelectCitation(citId)}
      />
    </div>
  );
};
