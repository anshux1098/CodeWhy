import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Command,
  ExternalLink,
  FileCode,
  GitBranch,
  GitCommit,
  GitPullRequest,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { DecisionDetail, DecisionListItem, Repository } from '../types';
import { branchFromScope } from '../lib/repoBranch';
import { fetchDecisionDetail, fetchRepositoryDecisions } from '../services/api';
import { ArcheologyWorkflow } from './ArcheologyWorkflow';
import { PillarsSection } from './PillarsSection';

interface HeroProps {
  onNavigateToWorkspace?: (initialQuestion?: string) => void;
  repositories?: Repository[];
  selectedRepo?: Repository | null;
  onSelectRepo?: (repo: Repository) => void;
}

const PANEL_WIDTH = 320;
const PANEL_HEIGHT = 380;
const PANEL_MARGIN = 16;
const PANEL_GAP = 14;

interface PanelPosition {
  left: number;
  top: number;
}

/** Panel identity plus the selection it was opened against. */
interface PanelSelection {
  repoId: string;
  selectionAtOpen: string | null;
}

interface SpecimenSnapshot {
  repoId: string;
  items: DecisionListItem[];
  featuredId: string | null;
  details: Record<string, DecisionDetail>;
  failed: boolean;
}

const formatDate = (value?: string | null): string | null => {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
};

const ownerOf = (repo: Repository): string | null => {
  if (repo.owner) return repo.owner;
  const fullName = repo.full_name;
  if (!fullName) return null;
  const [namespace] = fullName.split('/');
  return namespace || null;
};

const statusBadgeClass = (state?: string | null): string => {
  switch (state) {
    case 'ACTIVE':
      return 'status-badge-active';
    case 'SUPERSEDED':
      return 'status-badge-superseded';
    case 'REJECTED':
      return 'status-badge-rejected';
    default:
      return 'status-badge-unresolved';
  }
};

const statusDotClass = (state?: string | null): string => {
  switch (state) {
    case 'ACTIVE':
      return 'status-dot-active';
    case 'SUPERSEDED':
      return 'status-dot-superseded';
    case 'REJECTED':
      return 'status-dot-rejected';
    default:
      return 'status-dot-unresolved';
  }
};

const pickFeaturedDecision = (items: DecisionListItem[]): DecisionListItem | null => {
  if (items.length === 0) return null;
  const activeWithLineage = items.find(
    (item) =>
      item.state === 'ACTIVE' &&
      ((item.supersedes?.length ?? 0) > 0 || (item.superseded_by?.length ?? 0) > 0),
  );
  if (activeWithLineage) return activeWithLineage;
  const anyWithLineage = items.find(
    (item) => (item.supersedes?.length ?? 0) > 0 || (item.superseded_by?.length ?? 0) > 0,
  );
  if (anyWithLineage) return anyWithLineage;
  const active = items.find((item) => item.state === 'ACTIVE');
  return active ?? items[0];
};

const sourceLabelOf = (detail: DecisionDetail | null, item: DecisionListItem | null): string | null => {
  const src = detail?.source;
  if (src?.type) {
    return src.number != null ? `${src.type} #${src.number}` : src.type;
  }
  const url = detail?.citations?.[0]?.source_url || item?.source_url;
  if (!url) return null;
  const prMatch = /\/pull\/(\d+)/i.exec(url);
  if (prMatch) return `PR #${prMatch[1]}`;
  const issueMatch = /\/issues\/(\d+)/i.exec(url);
  if (issueMatch) return `Issue #${issueMatch[1]}`;
  return 'Verified source';
};

export const Hero: React.FC<HeroProps> = ({
  onNavigateToWorkspace,
  repositories = [],
  selectedRepo = null,
  onSelectRepo,
}) => {
  const heroRef = useRef<HTMLElement>(null);
  const [hoveredRepoId, setHoveredRepoId] = useState<string | null>(null);
  const [panelState, setPanelState] = useState<PanelSelection | null>(null);
  const [panelPos, setPanelPos] = useState<PanelPosition | null>(null);

  const panelRef = useRef<HTMLDivElement>(null);
  const panelTriggerRef = useRef<HTMLButtonElement | null>(null);

  // Live Decision Specimen state (keyed by repoId — never flashes stale data across repos)
  const [specimen, setSpecimen] = useState<SpecimenSnapshot | null>(null);
  const [activeDecisionState, setActiveDecisionState] = useState<{
    repoId: string;
    id: string;
  } | null>(null);

  const selectedRepoId = selectedRepo?.id ?? null;

  // Fetch a real decision specimen + detail for the active repository.
  useEffect(() => {
    if (!selectedRepoId || typeof fetch !== 'function') return;
    let cancelled = false;

    const load = async () => {
      try {
        const list = await fetchRepositoryDecisions(selectedRepoId, { limit: 12 });
        if (cancelled) return;
        const items = list?.items ?? [];
        const featured = pickFeaturedDecision(items);
        let featuredDetail: DecisionDetail | null = null;
        if (featured) {
          try {
            featuredDetail = await fetchDecisionDetail(featured.id);
          } catch {
            // Gracefully fall back to list item metadata if detail lookup fails
          }
        }
        if (cancelled) return;
        setSpecimen({
          repoId: selectedRepoId,
          items,
          featuredId: featured?.id ?? null,
          details: featuredDetail ? { [featuredDetail.id]: featuredDetail } : {},
          failed: false,
        });
      } catch {
        if (cancelled) return;
        setSpecimen({
          repoId: selectedRepoId,
          items: [],
          featuredId: null,
          details: {},
          failed: true,
        });
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [selectedRepoId]);

  const currentSpecimen = specimen && specimen.repoId === selectedRepoId ? specimen : null;
  const activeDecisionId =
    activeDecisionState && activeDecisionState.repoId === selectedRepoId
      ? activeDecisionState.id
      : currentSpecimen?.featuredId ?? null;

  // Fetch neighboring decision detail lazily when clicking the lineage strip.
  useEffect(() => {
    if (!selectedRepoId || !activeDecisionId || !currentSpecimen) return;
    if (currentSpecimen.details[activeDecisionId]) return;
    let cancelled = false;

    const loadNeighbor = async () => {
      try {
        const detail = await fetchDecisionDetail(activeDecisionId);
        if (cancelled) return;
        setSpecimen((prev) => {
          if (!prev || prev.repoId !== selectedRepoId) return prev;
          return {
            ...prev,
            details: { ...prev.details, [detail.id]: detail },
          };
        });
      } catch {
        // Keep whatever list summary we already have
      }
    };

    void loadNeighbor();
    return () => {
      cancelled = true;
    };
  }, [selectedRepoId, activeDecisionId, currentSpecimen]);

  const activeItem = useMemo(() => {
    if (!currentSpecimen || !activeDecisionId) return null;
    return currentSpecimen.items.find((item) => item.id === activeDecisionId) ?? null;
  }, [currentSpecimen, activeDecisionId]);

  const activeDetail =
    currentSpecimen && activeDecisionId ? currentSpecimen.details[activeDecisionId] ?? null : null;

  const specimenLoading = selectedRepoId !== null && currentSpecimen === null;
  const activeSummary = activeDetail?.summary ?? activeItem?.summary ?? null;
  const activeState = activeDetail?.state ?? activeItem?.state ?? null;
  const activeDate = formatDate(
    activeDetail?.effective_at ?? activeDetail?.recorded_at ?? activeItem?.date ?? null,
  );
  const activeQuote = activeDetail?.citations?.[0] ?? null;
  const activeSupersedes = activeDetail?.supersedes ?? activeItem?.supersedes ?? [];
  const activeSupersededBy = activeDetail?.superseded_by ?? activeItem?.superseded_by ?? [];
  const activeSourceLabel = sourceLabelOf(activeDetail, activeItem);
  const isViewingNeighbor =
    Boolean(currentSpecimen?.featuredId) && activeDecisionId !== currentSpecimen?.featuredId;

  const closePanel = useCallback((restoreFocus = false) => {
    setPanelState(null);
    setPanelPos(null);
    if (restoreFocus) panelTriggerRef.current?.focus({ preventScroll: true });
  }, []);

  const openPanel = useCallback(
    (repo: Repository, trigger: HTMLButtonElement) => {
      const rect = trigger.getBoundingClientRect();
      const heroRect = heroRef.current?.getBoundingClientRect();

      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const minLeft = Math.max((heroRect?.left ?? 0) + PANEL_MARGIN, PANEL_MARGIN);
      const maxLeft = Math.max(minLeft, window.innerWidth - PANEL_WIDTH - PANEL_MARGIN);
      const minTop = Math.max((heroRect?.top ?? 0) + 12, 74);
      const maxTop = Math.max(minTop, window.innerHeight - PANEL_HEIGHT - PANEL_MARGIN);

      const clamp = (value: number, min: number, max: number) =>
        Math.max(min, Math.min(value, max));

      const candidates: PanelPosition[] = [
        { left: centerX - PANEL_WIDTH / 2, top: rect.top - PANEL_GAP - PANEL_HEIGHT },
        { left: centerX - PANEL_WIDTH / 2, top: rect.bottom + PANEL_GAP },
        { left: rect.right + PANEL_GAP, top: centerY - PANEL_HEIGHT / 2 },
        { left: rect.left - PANEL_GAP - PANEL_WIDTH, top: centerY - PANEL_HEIGHT / 2 },
      ].map((candidate) => ({
        left: clamp(candidate.left, minLeft, maxLeft),
        top: clamp(candidate.top, minTop, maxTop),
      }));

      const position = candidates[0];
      panelTriggerRef.current = trigger;
      setPanelPos(position);
      setPanelState({ repoId: repo.id, selectionAtOpen: selectedRepoId });
    },
    [selectedRepoId],
  );

  const panelRepoId = panelState?.repoId ?? null;
  const panelRepo = useMemo(
    () => (panelRepoId ? repositories.find((repo) => repo.id === panelRepoId) ?? null : null),
    [repositories, panelRepoId],
  );

  const openPanelRepo =
    panelState && panelRepo && panelState.selectionAtOpen === selectedRepoId ? panelRepo : null;

  const panelBranch = openPanelRepo ? branchFromScope(openPanelRepo.scope) : null;
  const panelOwner = openPanelRepo ? ownerOf(openPanelRepo) : null;
  const panelRebuilt = openPanelRepo ? formatDate(openPanelRepo.last_rebuilt_at) : null;

  // Dismiss the panel on Escape, outside press, or viewport resize.
  useEffect(() => {
    if (!panelRepoId) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      closePanel(true);
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if ((target as Element).closest?.('[data-cw-repo]')) return;
      closePanel(false);
    };
    const onResize = () => closePanel(false);

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('resize', onResize);
    };
  }, [panelRepoId, closePanel]);

  useEffect(() => {
    if (!panelRepoId) return;
    panelRef.current?.focus({ preventScroll: true });
  }, [panelRepoId]);

  const handleSwitch = () => {
    if (!openPanelRepo) return;
    onSelectRepo?.(openPanelRepo);
    closePanel(true);
  };

  const handleInvestigateRepo = () => {
    closePanel(false);
    onNavigateToWorkspace?.();
  };

  const handleOpenCommandPalette = () => {
    const isMac = typeof navigator !== 'undefined' && /mac|iphone|ipad|ipod/i.test(navigator.platform);
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'k',
        metaKey: isMac,
        ctrlKey: !isMac,
        bubbles: true,
        cancelable: true,
      }),
    );
  };

  const handleSelectLineageDecision = (decisionId: string) => {
    if (!selectedRepoId) return;
    setActiveDecisionState({ repoId: selectedRepoId, id: decisionId });
  };

  return (
    <div className="w-full" style={{ color: 'var(--text)' }}>
      {/* ── Above-the-Fold Asymmetric Editorial Hero ───────────────── */}
      <section
        ref={heroRef}
        className={`cw-hero relative overflow-x-clip flex items-center px-5 sm:px-8 lg:px-12 py-10 sm:py-12 lg:py-14${
          panelRepoId ? ' is-panel-open' : ''
        }`}
        style={{
          minHeight: 'calc(100svh - var(--cw-header-h, 62px) - 52px)',
          background: 'transparent',
        }}
      >
        {/* Subtle decorative hairline arc indicator (preserves .cw-arc-seg contract) */}
        <svg
          className="cw-arc-svg pointer-events-none absolute inset-0 w-full h-full opacity-40"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <path
            data-cw-seg="selected"
            className={`cw-arc-seg${selectedRepoId ? ' is-selected' : ''}`}
            d="M 6 92 Q 50 84 94 92"
            fill="none"
            stroke="var(--primary)"
            strokeWidth="0.18"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          <path
            data-cw-seg="hovered"
            className={`cw-arc-seg${hoveredRepoId ? ' is-hovered' : ''}`}
            d="M 6 92 Q 50 84 94 92"
            fill="none"
            stroke="var(--secondary)"
            strokeWidth="0.22"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        <div className="relative z-10 max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* ── Left Column: Editorial Headline + CTAs + Constellation ── */}
          <div className="lg:col-span-6 xl:col-span-7 flex flex-col items-start text-left gap-6">
            {/* Live Repository Eyebrow Pill */}
            <div
              className="cw-eyebrow inline-flex flex-wrap items-center gap-2.5 px-3.5 py-1.5 rounded-full border text-[11px] font-mono tracking-[0.04em]"
              style={{
                backgroundColor: 'var(--surface-glass)',
                borderColor: 'var(--border)',
                color: 'var(--text-muted)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
              }}
            >
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full motion-safe:animate-pulse shrink-0"
                style={{
                  backgroundColor: 'var(--secondary)',
                  boxShadow: '0 0 8px var(--secondary)',
                }}
              />
              {selectedRepo ? (
                <>
                  <span className="font-semibold" style={{ color: 'var(--text)' }}>
                    {selectedRepo.name}
                  </span>
                  <span style={{ color: 'var(--border-strong)' }} aria-hidden="true">
                    ·
                  </span>
                  <span className="tabular-nums">
                    <strong style={{ color: 'var(--text)' }}>{selectedRepo.counts.decisions}</strong>{' '}
                    decisions
                  </span>
                  <span style={{ color: 'var(--border-strong)' }} aria-hidden="true">
                    ·
                  </span>
                  <span className="tabular-nums">
                    <strong style={{ color: 'var(--text)' }}>{selectedRepo.counts.commits}</strong>{' '}
                    commits
                  </span>
                </>
              ) : (
                <span className="uppercase tracking-[0.14em] text-[10px]">
                  Code Archeology · Temporal Decision Provenance
                </span>
              )}
            </div>

            {/* Monumental Display Headline */}
            <h1
              className="text-5xl sm:text-6xl xl:text-[4.65rem] font-bold tracking-[-0.04em] leading-[0.98]"
              style={{
                fontFamily: 'var(--font-display)',
                color: 'var(--text)',
                textWrap: 'balance',
              }}
            >
              Excavate the{' '}
              <em
                className="font-normal inline-block"
                style={{
                  fontFamily: 'var(--font-serif)',
                  fontStyle: 'italic',
                  color: 'var(--primary)',
                  paddingRight: '0.06em',
                }}
              >
                why
              </em>{' '}
              behind every line.
            </h1>

            {/* Editorial Tagline */}
            <p
              className="text-base sm:text-lg leading-relaxed max-w-xl"
              style={{
                color: 'var(--text-muted)',
                textWrap: 'balance',
              }}
            >
              Every line carries a debate, a revert, or a constraint. CodeWhy surfaces character-verified reasoning from real Git history — and refuses to guess when evidence is missing.
            </p>

            {/* Primary CTA + Command Palette Trigger */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigateToWorkspace?.()}
                className="group inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5 cursor-pointer border"
                style={{
                  backgroundColor: 'var(--primary)',
                  color: 'var(--accent-contrast)',
                  borderColor: 'var(--primary-strong, var(--primary))',
                  boxShadow: '0 10px 28px var(--primary-glow, rgba(224, 159, 90, 0.25))',
                }}
              >
                <span>Start Investigation</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={handleOpenCommandPalette}
                className="inline-flex items-center gap-2 px-4 py-3.5 rounded-xl text-sm font-medium border transition-colors cursor-pointer"
                style={{
                  backgroundColor: 'var(--surface-glass)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                  backdropFilter: 'blur(12px)',
                  WebkitBackdropFilter: 'blur(12px)',
                }}
              >
                <Command className="w-3.5 h-3.5" style={{ color: 'var(--text-subtle)' }} />
                <span>Command Palette</span>
                <kbd
                  className="ml-1 px-1.5 py-0.5 rounded font-mono text-[10px] border"
                  style={{
                    backgroundColor: 'var(--surface-lowest)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-muted)',
                  }}
                >
                  ⌘K
                </kbd>
              </button>
            </div>

            {/* Compact Interactive Repository Constellation Strip */}
            {repositories.length > 0 && (
              <div className="w-full pt-5 border-t" style={{ borderColor: 'var(--border-subtle, var(--border))' }}>
                <p
                  className="font-mono text-[10px] uppercase tracking-[0.18em] mb-3"
                  style={{ color: 'var(--text-subtle)' }}
                >
                  Indexed Constellation · Select a node to inspect
                </p>
                <div
                  className="flex flex-wrap items-center gap-2.5"
                  role="group"
                  aria-label="Repositories"
                >
                  {repositories.map((repo, index) => {
                    const isSelected = selectedRepoId === repo.id;
                    const isOpen = panelRepoId === repo.id;
                    const branch = branchFromScope(repo.scope);

                    return (
                      <button
                        key={repo.id}
                        type="button"
                        data-cw-repo={repo.id}
                        className={`cw-repo-star group${isSelected ? ' is-selected' : ''}`}
                        aria-label={`Repository ${repo.name}, ${
                          isSelected ? 'current repository' : 'switch repository'
                        }${branch ? `, branch ${branch}` : ''}`}
                        aria-haspopup="dialog"
                        aria-expanded={isOpen}
                        aria-controls={isOpen ? 'cw-repo-panel' : undefined}
                        aria-describedby={`cw-repo-tip-${index}`}
                        onPointerEnter={() => setHoveredRepoId(repo.id)}
                        onPointerLeave={() =>
                          setHoveredRepoId((current) => (current === repo.id ? null : current))
                        }
                        onFocus={() => setHoveredRepoId(repo.id)}
                        onBlur={() =>
                          setHoveredRepoId((current) => (current === repo.id ? null : current))
                        }
                        onClick={(event) => {
                          if (isOpen) {
                            closePanel(true);
                            return;
                          }
                          openPanel(repo, event.currentTarget);
                        }}
                      >
                        <span
                          aria-hidden="true"
                          className="w-2 h-2 rounded-full shrink-0 transition-transform duration-150 group-hover:scale-125"
                          style={{
                            backgroundColor: isSelected ? 'var(--primary)' : 'var(--text-subtle)',
                            boxShadow: isSelected ? '0 0 8px var(--primary)' : 'none',
                          }}
                        />
                        <span className="font-medium whitespace-nowrap">{repo.name}</span>
                        {branch && (
                          <span
                            className="text-[10px] opacity-80 hidden sm:inline whitespace-nowrap"
                            style={{ color: isSelected ? 'var(--primary)' : 'var(--text-subtle)' }}
                          >
                            :{branch}
                          </span>
                        )}

                        {/* Edge-safe Hover Tooltip (opens below to avoid overlapping eyebrow or upper rows) */}
                        <span
                          id={`cw-repo-tip-${index}`}
                          role="tooltip"
                          className="pointer-events-none absolute top-[calc(100%+10px)] z-30 w-max max-w-[220px] px-3 py-2 rounded-lg border text-left opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-visible:opacity-100 group-focus-visible:visible transition-all duration-150 shadow-xl"
                          style={{
                            left: index === 0 ? 0 : '50%',
                            transform: index === 0 ? 'none' : 'translateX(-50%)',
                            backgroundColor: 'var(--surface-raised)',
                            borderColor: 'var(--border-strong)',
                            color: 'var(--text)',
                          }}
                        >
                          <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em]" style={{ color: 'var(--text-subtle)' }}>
                            <GitBranch className="w-3 h-3" style={{ color: 'var(--primary)' }} aria-hidden="true" />
                            <span>Repository</span>
                          </span>
                          <span className="block mt-1 font-mono text-xs font-semibold" style={{ color: 'var(--text)' }}>
                            {repo.name}
                          </span>
                          <span
                            className="block mt-0.5 font-mono text-[9px] uppercase tracking-[0.12em]"
                            style={{ color: isSelected ? 'var(--primary)' : 'var(--secondary)' }}
                          >
                            {isSelected ? 'Current repository' : 'Switch repository'}
                          </span>
                          {branch && (
                            <span className="block mt-0.5 font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              branch {branch}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* ── Right Column: Live Interactive Decision Specimen Card ── */}
          <div className="lg:col-span-6 xl:col-span-5">
            <div
              className="relative rounded-2xl border overflow-hidden transition-colors duration-200"
              style={{
                backgroundColor: 'var(--surface-glass)',
                borderColor: 'var(--border-strong)',
                boxShadow:
                  '0 28px 80px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
                backdropFilter: 'blur(22px)',
                WebkitBackdropFilter: 'blur(22px)',
              }}
            >
              {/* Top architectural copper/verdigris hairline */}
              <span
                aria-hidden="true"
                className="block h-[2px] w-full"
                style={{
                  background:
                    'linear-gradient(90deg, var(--primary) 0%, var(--secondary) 65%, transparent 100%)',
                }}
              />

              {/* Dossier Card Header */}
              <div
                className="flex items-center justify-between gap-3 px-6 py-3.5 border-b"
                style={{
                  borderColor: 'var(--border)',
                  backgroundColor: 'var(--surface-lowest)',
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      activeState ? statusDotClass(activeState) : ''
                    }`}
                    style={!activeState ? { backgroundColor: 'var(--secondary)' } : undefined}
                    aria-hidden="true"
                  />
                  <span
                    className="font-mono text-[10px] uppercase tracking-[0.16em] truncate"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {activeDecisionId ? `Specimen · ${activeDecisionId}` : 'Live Decision Specimen'}
                  </span>
                </div>

                {activeState ? (
                  <span
                    className={`shrink-0 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] px-2.5 py-0.5 rounded-full ${statusBadgeClass(
                      activeState,
                    )}`}
                  >
                    {activeState}
                  </span>
                ) : selectedRepo?.fixture ? (
                  <span
                    className="shrink-0 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] px-2 py-0.5 rounded-full border"
                    style={{
                      color: 'var(--amber)',
                      borderColor: 'var(--amber-border, var(--border))',
                      backgroundColor: 'var(--amber-soft, transparent)',
                    }}
                  >
                    Sample
                  </span>
                ) : null}
              </div>

              {/* Dossier Body */}
              <div className="p-6 space-y-5">
                {specimenLoading ? (
                  <div className="space-y-4 py-2" aria-label="Loading live decision specimen">
                    <div className="h-6 w-3/4 rounded-lg skeleton-shimmer" />
                    <div className="h-4 w-full rounded skeleton-shimmer" />
                    <div className="h-20 w-full rounded-xl skeleton-shimmer" />
                    <div className="h-8 w-2/3 rounded-lg skeleton-shimmer" />
                  </div>
                ) : activeSummary ? (
                  <>
                    {/* Decision Headline */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]" style={{ color: 'var(--text-subtle)' }}>
                        {activeDate && <span>Effective {activeDate}</span>}
                        {activeDate && activeSourceLabel && <span aria-hidden="true">·</span>}
                        {activeSourceLabel && (
                          <span style={{ color: 'var(--secondary)' }}>{activeSourceLabel}</span>
                        )}
                        {isViewingNeighbor && currentSpecimen?.featuredId && (
                          <button
                            type="button"
                            onClick={() => handleSelectLineageDecision(currentSpecimen.featuredId!)}
                            className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded-md border transition-colors cursor-pointer"
                            style={{
                              borderColor: 'var(--border)',
                              color: 'var(--primary)',
                              backgroundColor: 'var(--surface-raised)',
                            }}
                          >
                            <RotateCcw className="w-2.5 h-2.5" />
                            <span>Reset</span>
                          </button>
                        )}
                      </div>

                      <h2
                        className="text-xl sm:text-[1.35rem] font-bold tracking-[-0.02em] leading-snug"
                        style={{
                          fontFamily: 'var(--font-display)',
                          color: 'var(--text)',
                        }}
                      >
                        {activeSummary}
                      </h2>
                    </div>

                    {/* Verbatim Evidence Quote Bar */}
                    {activeQuote ? (
                      <blockquote
                        className="pl-4 py-2.5 pr-3 rounded-r-xl border-l-2"
                        style={{
                          borderColor: 'var(--primary)',
                          backgroundColor: 'var(--surface-raised)',
                        }}
                      >
                        <p
                          className="text-[1.08rem] leading-[1.45] line-clamp-4"
                          style={{
                            fontFamily: 'var(--font-serif)',
                            fontStyle: 'italic',
                            color: 'var(--text)',
                          }}
                        >
                          “{activeQuote.quote}”
                        </p>
                        <footer
                          className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]"
                          style={{ color: 'var(--text-subtle)' }}
                        >
                          <span>
                            {activeQuote.author ? `@${activeQuote.author}` : activeQuote.source_type}
                            {' · verbatim match'}
                          </span>
                          <span
                            className="inline-flex items-center gap-1 font-semibold"
                            style={{ color: 'var(--secondary)' }}
                          >
                            <Check className="w-3 h-3" aria-hidden="true" />
                            Verified
                          </span>
                        </footer>
                      </blockquote>
                    ) : activeDetail?.rationale ? (
                      <div
                        className="pl-4 py-2.5 pr-3 rounded-r-xl border-l-2"
                        style={{
                          borderColor: 'var(--secondary)',
                          backgroundColor: 'var(--surface-raised)',
                        }}
                      >
                        <p
                          className="text-xs leading-relaxed line-clamp-3"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {activeDetail.rationale}
                        </p>
                      </div>
                    ) : null}

                    {/* Interactive Mini Lineage Strip */}
                    {(activeSupersedes.length > 0 || activeSupersededBy.length > 0) && (
                      <div
                        className="pt-4 border-t space-y-2"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <p
                          className="font-mono text-[10px] uppercase tracking-[0.16em]"
                          style={{ color: 'var(--text-subtle)' }}
                        >
                          Decision Lineage · Click to step
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                          {activeSupersedes.slice(0, 2).map((prevId) => (
                            <React.Fragment key={prevId}>
                              <button
                                type="button"
                                onClick={() => handleSelectLineageDecision(prevId)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border transition-colors cursor-pointer"
                                style={{
                                  backgroundColor: 'var(--surface-lowest)',
                                  borderColor: 'var(--border)',
                                  color: 'var(--text-muted)',
                                }}
                              >
                                <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                                <span>{prevId}</span>
                              </button>
                              <span style={{ color: 'var(--text-subtle)' }} aria-hidden="true">
                                →
                              </span>
                            </React.Fragment>
                          ))}

                          <span
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-semibold"
                            style={{
                              backgroundColor: 'var(--primary-soft, rgba(224, 159, 90, 0.14))',
                              borderColor: 'var(--primary)',
                              color: 'var(--text)',
                            }}
                          >
                            {activeDecisionId}
                          </span>

                          {activeSupersededBy.slice(0, 2).map((nextId) => (
                            <React.Fragment key={nextId}>
                              <span style={{ color: 'var(--text-subtle)' }} aria-hidden="true">
                                →
                              </span>
                              <button
                                type="button"
                                onClick={() => handleSelectLineageDecision(nextId)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border transition-colors cursor-pointer"
                                style={{
                                  backgroundColor: 'var(--surface-lowest)',
                                  borderColor: 'var(--border)',
                                  color: 'var(--secondary)',
                                }}
                              >
                                <span>{nextId}</span>
                                <ArrowRight className="w-3 h-3" aria-hidden="true" />
                              </button>
                            </React.Fragment>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                ) : selectedRepo ? (
                  /* Honest fallback specimen strictly from selectedRepo metadata */
                  <div className="space-y-4">
                    <div>
                      <p
                        className="font-mono text-[10px] uppercase tracking-[0.16em] mb-1"
                        style={{ color: 'var(--text-subtle)' }}
                      >
                        Active Archive
                      </p>
                      <h2
                        className="text-2xl font-bold tracking-[-0.025em]"
                        style={{
                          fontFamily: 'var(--font-display)',
                          color: 'var(--text)',
                        }}
                      >
                        {selectedRepo.name}
                      </h2>
                      {selectedRepo.scope && (
                        <p className="text-xs mt-1 font-mono" style={{ color: 'var(--text-muted)' }}>
                          {selectedRepo.scope}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div
                        className="rounded-xl p-3 border"
                        style={{
                          backgroundColor: 'var(--surface-raised)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        <span className="font-mono text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-subtle)' }}>
                          Decisions
                        </span>
                        <div className="mt-1 text-2xl font-bold tabular-nums" style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}>
                          {selectedRepo.counts.decisions}
                        </div>
                      </div>
                      <div
                        className="rounded-xl p-3 border"
                        style={{
                          backgroundColor: 'var(--surface-raised)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        <span className="font-mono text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-subtle)' }}>
                          Entities
                        </span>
                        <div className="mt-1 text-2xl font-bold tabular-nums" style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}>
                          {selectedRepo.counts.entities}
                        </div>
                      </div>
                      <div
                        className="rounded-xl p-3 border"
                        style={{
                          backgroundColor: 'var(--surface-raised)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        <span className="font-mono text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-subtle)' }}>
                          Pull Requests
                        </span>
                        <div className="mt-1 text-2xl font-bold tabular-nums" style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}>
                          {selectedRepo.counts.pull_requests}
                        </div>
                      </div>
                      <div
                        className="rounded-xl p-3 border"
                        style={{
                          backgroundColor: 'var(--surface-raised)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        <span className="font-mono text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-subtle)' }}>
                          Commits
                        </span>
                        <div className="mt-1 text-2xl font-bold tabular-nums" style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}>
                          {selectedRepo.counts.commits}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="py-8 text-center space-y-2">
                    <p
                      className="text-lg font-normal"
                      style={{
                        fontFamily: 'var(--font-serif)',
                        fontStyle: 'italic',
                        color: 'var(--text-muted)',
                      }}
                    >
                      Select a repository to inspect its verified decision record.
                    </p>
                  </div>
                )}
              </div>

              {/* Dossier Footer Action */}
              <div
                className="flex items-center justify-between gap-3 px-6 py-3.5 border-t"
                style={{
                  borderColor: 'var(--border)',
                  backgroundColor: 'var(--surface-lowest)',
                }}
              >
                <span className="font-mono text-[10px] truncate" style={{ color: 'var(--text-subtle)' }}>
                  {selectedRepo ? selectedRepo.full_name ?? selectedRepo.name : 'No target selected'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onNavigateToWorkspace?.(
                      activeSummary ? `Why was this decided: ${activeSummary}` : undefined,
                    )
                  }
                  className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold transition-opacity hover:opacity-80 cursor-pointer"
                  style={{ color: 'var(--primary)' }}
                >
                  <span>Inspect in Workbench</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ── Floating Repository Details Dialog (preserved contract) ── */}
        {openPanelRepo && panelPos && (
          <div
            ref={panelRef}
            id="cw-repo-panel"
            className="cw-repo-panel"
            role="dialog"
            aria-modal="false"
            aria-labelledby="cw-repo-panel-title"
            tabIndex={-1}
            style={
              {
                '--cw-panel-left': `${panelPos.left}px`,
                '--cw-panel-top': `${panelPos.top}px`,
                zIndex: 70,
                width: PANEL_WIDTH,
                backgroundColor: 'var(--surface-glass)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text)',
                boxShadow: '0 28px 68px rgba(0, 0, 0, 0.36)',
                backdropFilter: 'blur(22px)',
                WebkitBackdropFilter: 'blur(22px)',
              } as React.CSSProperties
            }
          >
            <button
              type="button"
              className="cw-panel-close"
              aria-label={`Close details for ${openPanelRepo.name}`}
              onClick={() => closePanel(true)}
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <p className="cw-panel-eyebrow" style={{ color: 'var(--text-subtle)' }}>
              <GitBranch className="h-3 w-3" style={{ color: 'var(--primary)' }} aria-hidden="true" />
              <span>Repository</span>
              {openPanelRepo.fixture && (
                <span
                  className="cw-panel-fixture"
                  style={{
                    borderColor: 'var(--amber-border, var(--border))',
                    backgroundColor: 'var(--amber-soft, transparent)',
                    color: 'var(--amber)',
                  }}
                >
                  fixture
                </span>
              )}
            </p>

            <h2
              className="cw-panel-title"
              id="cw-repo-panel-title"
              style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}
            >
              {openPanelRepo.name}
            </h2>

            <dl className="cw-panel-meta">
              {panelOwner && (
                <>
                  <dt style={{ color: 'var(--text-subtle)' }}>Owner</dt>
                  <dd style={{ color: 'var(--text)' }}>{panelOwner}</dd>
                </>
              )}
              {panelBranch && (
                <>
                  <dt style={{ color: 'var(--text-subtle)' }}>Branch</dt>
                  <dd>
                    <span style={{ color: 'var(--primary)' }}>{panelBranch}</span>
                  </dd>
                </>
              )}
              <dt style={{ color: 'var(--text-subtle)' }}>URL</dt>
              <dd>
                <a
                  className="cw-panel-url"
                  href={openPanelRepo.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  style={{ color: 'var(--secondary)' }}
                >
                  <span>{openPanelRepo.url.replace(/^https?:\/\//, '')}</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </dd>
            </dl>

            <div
              className="grid grid-cols-2 gap-2 mt-4 pt-3.5 border-t"
              style={{ borderColor: 'var(--border)' }}
            >
              <div
                className="rounded-lg px-2.5 py-2 border"
                style={{ backgroundColor: 'var(--surface-lowest)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider" style={{ color: 'var(--text-subtle)' }}>
                  <ShieldCheck className="w-3 h-3" style={{ color: 'var(--secondary)' }} aria-hidden="true" />
                  <span>Decisions</span>
                </div>
                <div className="mt-1 text-sm font-mono font-semibold tabular-nums" style={{ color: 'var(--text)' }}>
                  {openPanelRepo.counts.decisions}
                </div>
              </div>

              <div
                className="rounded-lg px-2.5 py-2 border"
                style={{ backgroundColor: 'var(--surface-lowest)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider" style={{ color: 'var(--text-subtle)' }}>
                  <FileCode className="w-3 h-3" style={{ color: 'var(--primary)' }} aria-hidden="true" />
                  <span>Entities</span>
                </div>
                <div className="mt-1 text-sm font-mono font-semibold tabular-nums" style={{ color: 'var(--text)' }}>
                  {openPanelRepo.counts.entities}
                </div>
              </div>

              <div
                className="rounded-lg px-2.5 py-2 border"
                style={{ backgroundColor: 'var(--surface-lowest)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider" style={{ color: 'var(--text-subtle)' }}>
                  <GitPullRequest className="w-3 h-3" style={{ color: 'var(--secondary)' }} aria-hidden="true" />
                  <span>PRs</span>
                </div>
                <div className="mt-1 text-sm font-mono font-semibold tabular-nums" style={{ color: 'var(--text)' }}>
                  {openPanelRepo.counts.pull_requests}
                </div>
              </div>

              <div
                className="rounded-lg px-2.5 py-2 border"
                style={{ backgroundColor: 'var(--surface-lowest)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider" style={{ color: 'var(--text-subtle)' }}>
                  <GitCommit className="w-3 h-3" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
                  <span>Commits</span>
                </div>
                <div className="mt-1 text-sm font-mono font-semibold tabular-nums" style={{ color: 'var(--text)' }}>
                  {openPanelRepo.counts.commits}
                </div>
              </div>
            </div>

            {(openPanelRepo.sources_analyzed != null || panelRebuilt) && (
              <p className="cw-panel-note" style={{ color: 'var(--text-subtle)' }}>
                {openPanelRepo.sources_analyzed != null && (
                  <span>{openPanelRepo.sources_analyzed} sources analyzed</span>
                )}
                {panelRebuilt && <span>Last graph rebuild: {panelRebuilt}</span>}
              </p>
            )}

            <div className="cw-panel-actions flex-col gap-2">
              {selectedRepoId === openPanelRepo.id ? (
                <>
                  <span
                    className="cw-panel-selected"
                    style={{
                      borderColor: 'var(--secondary)',
                      backgroundColor: 'var(--secondary-soft, rgba(58, 209, 197, 0.1))',
                      color: 'var(--secondary)',
                    }}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Current repository
                  </span>
                  {onNavigateToWorkspace && (
                    <button
                      type="button"
                      onClick={handleInvestigateRepo}
                      className="inline-flex items-center justify-center gap-2 w-full px-3 py-2 rounded-lg text-xs font-semibold border transition-opacity hover:opacity-90 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--primary)',
                        borderColor: 'var(--primary)',
                        color: 'var(--accent-contrast)',
                      }}
                    >
                      Investigate repository
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  className="cw-panel-switch"
                  onClick={handleSwitch}
                  style={{
                    backgroundColor: 'var(--primary)',
                    borderColor: 'var(--primary)',
                    color: 'var(--accent-contrast)',
                  }}
                >
                  Switch to repository
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* ── Below-the-Fold 3-Act Editorial Scroll Story ───────────── */}
      <ArcheologyWorkflow />
      <PillarsSection />
    </div>
  );
};
