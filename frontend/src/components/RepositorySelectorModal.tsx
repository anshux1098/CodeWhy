import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Repository } from '../types';
import { startIngest, fetchIngestStatus, fetchRepository } from '../services/api';
import type { IngestJobStatus } from '../services/api';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Database,
  ExternalLink,
  FileCode,
  GitBranch,
  GitCommit,
  GitPullRequest,
  Layers,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';

interface LegacyRepositorySelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  repositories: Repository[];
  selectedRepo: Repository | null;
  onSelectRepo: (repo: Repository) => void;
  onAddNewRepo?: (newRepo: Repository) => void;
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

const INGEST_STEPS = [
  { key: 'queued', label: 'Queue', threshold: 0 },
  { key: 'clone', label: 'Fetch', threshold: 18 },
  { key: 'mine', label: 'Mine', threshold: 48 },
  { key: 'verify', label: 'Verify', threshold: 75 },
  { key: 'done', label: 'Ready', threshold: 100 },
] as const;

export const LegacyRepositorySelectorModal: React.FC<LegacyRepositorySelectorModalProps> = ({
  isOpen,
  onClose,
  repositories,
  selectedRepo,
  onSelectRepo,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  if (!isOpen) return null;

  const q = searchQuery.trim().toLowerCase();
  const filteredRepos = repositories.filter(
    (r) =>
      r.name.toLowerCase().includes(q) ||
      (r.owner && r.owner.toLowerCase().includes(q)) ||
      (r.full_name && r.full_name.toLowerCase().includes(q)) ||
      (r.scope && r.scope.toLowerCase().includes(q)),
  );

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 sm:p-6">
      <div
        className="fixed inset-0 backdrop-blur-md"
        style={{ backgroundColor: 'rgba(7, 8, 11, 0.6)' }}
        onClick={onClose}
      />

      <div
        className="relative w-full max-w-xl rounded-2xl overflow-hidden z-10 flex flex-col border"
        style={{
          backgroundColor: 'var(--surface-glass)',
          borderColor: 'var(--border-strong)',
          boxShadow: '0 28px 80px rgba(0, 0, 0, 0.35)',
          backdropFilter: 'blur(22px)',
          WebkitBackdropFilter: 'blur(22px)',
          maxHeight: '80vh',
          color: 'var(--text)',
        }}
      >
        <div
          className="flex items-center justify-between px-5 py-4 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-3">
            <div
              className="p-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--primary-soft, rgba(224, 159, 90, 0.14))',
                borderColor: 'var(--primary)',
                color: 'var(--primary)',
              }}
            >
              <GitBranch className="w-4 h-4" />
            </div>
            <div>
              <h3
                className="text-sm font-bold"
                style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}
              >
                Select Repository
              </h3>
              <p className="text-[11px] mt-0.5 font-mono" style={{ color: 'var(--text-muted)' }}>
                Choose a repository to inspect architectural provenance
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border cursor-pointer transition-opacity hover:opacity-80"
            style={{
              color: 'var(--text-muted)',
              borderColor: 'var(--border)',
              backgroundColor: 'var(--surface-lowest)',
            }}
            aria-label="Close repository selector"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-4 pb-2">
          <div
            className="flex items-center gap-2 px-3 py-2 rounded-xl border"
            style={{ backgroundColor: 'var(--surface-lowest)', borderColor: 'var(--border)' }}
          >
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-subtle)' }} />
            <input
              type="text"
              placeholder="Filter repositories..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 bg-transparent border-none outline-none text-xs font-mono"
              style={{ color: 'var(--text)' }}
            />
          </div>
        </div>

        <div className="p-5 pt-3 flex flex-col gap-3 overflow-y-auto">
          {filteredRepos.length === 0 ? (
            <div className="text-center py-10 font-mono text-xs" style={{ color: 'var(--text-subtle)' }}>
              No repositories match "{searchQuery}"
            </div>
          ) : (
            filteredRepos.map((repo) => {
              const isSelected = selectedRepo?.id === repo.id;
              return (
                <div
                  key={repo.id}
                  onClick={() => {
                    onSelectRepo(repo);
                    onClose();
                  }}
                  className="rounded-xl p-4 cursor-pointer border transition-colors"
                  style={{
                    backgroundColor: isSelected
                      ? 'var(--primary-soft, rgba(224, 159, 90, 0.12))'
                      : 'var(--surface)',
                    borderColor: isSelected ? 'var(--primary)' : 'var(--border)',
                  }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-mono text-sm font-semibold truncate" style={{ color: 'var(--text)' }}>
                          {repo.name}
                        </span>
                        {isSelected && (
                          <span
                            className="flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded border"
                            style={{
                              color: 'var(--secondary)',
                              backgroundColor: 'var(--secondary-soft, rgba(58, 209, 197, 0.1))',
                              borderColor: 'var(--secondary)',
                            }}
                          >
                            <Check className="w-3 h-3" /> Active
                          </span>
                        )}
                        {repo.fixture && (
                          <span
                            className="text-[10px] font-mono px-1.5 py-0.5 rounded border"
                            style={{
                              color: 'var(--amber)',
                              backgroundColor: 'var(--amber-soft, transparent)',
                              borderColor: 'var(--amber-border, var(--border))',
                            }}
                          >
                            fixture
                          </span>
                        )}
                      </div>

                      {repo.scope && (
                        <p className="text-[11px] mb-2 truncate" style={{ color: 'var(--text-muted)' }}>
                          {repo.scope}
                        </p>
                      )}

                      <div
                        className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" style={{ color: 'var(--secondary)' }} />
                          {repo.counts.decisions} decisions
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <FileCode className="w-3 h-3" style={{ color: 'var(--primary)' }} />
                          {repo.counts.entities} entities
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <GitPullRequest className="w-3 h-3" style={{ color: 'var(--secondary)' }} />
                          {repo.counts.pull_requests} PRs
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <GitCommit className="w-3 h-3" style={{ color: 'var(--text-subtle)' }} />
                          {repo.counts.commits} commits
                        </span>
                      </div>
                    </div>

                    {repo.url && (
                      <a
                        href={repo.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="p-1.5 rounded-lg shrink-0 transition-opacity hover:opacity-80"
                        style={{ color: 'var(--text-subtle)' }}
                        title="Open on GitHub"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

interface RepositorySelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  repositories: Repository[];
  selectedRepo: Repository | null;
  onSelectRepo: (repo: Repository) => void;
  onAddNewRepo?: (newRepo: Repository) => void;
}

export const RepositorySelectorModal: React.FC<RepositorySelectorModalProps> = ({
  isOpen,
  onClose,
  repositories,
  selectedRepo,
  onSelectRepo,
  onAddNewRepo,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'existing' | 'custom'>('existing');
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  // Ingest state
  const [ingestRepo, setIngestRepo] = useState('');
  const [ingestMode, setIngestMode] = useState<'quick' | 'deep'>('quick');
  const [ingestFiles, setIngestFiles] = useState('');
  const [ingestJobId, setIngestJobId] = useState<string | null>(null);
  const [ingestStatus, setIngestStatus] = useState<IngestJobStatus | null>(null);
  const [ingestError, setIngestError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearPolling = useCallback(() => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!ingestJobId) return;
    clearPolling();
    intervalRef.current = setInterval(async () => {
      try {
        const status = await fetchIngestStatus(ingestJobId);
        setIngestStatus(status);
        if (status.status === 'done') {
          clearPolling();
          const canonicalSlug =
            status.repo ||
            ingestRepo
              .trim()
              .replace(/^https?:\/\/github\.com\//i, '')
              .replace(/\.git$/i, '')
              .replace(/^\/+|\/+$/g, '');
          const resultId = status.result_repo_id ?? canonicalSlug.replace('/', '-');
          let resolvedRepo: Repository = {
            id: resultId,
            name: canonicalSlug.split('/').pop() || canonicalSlug,
            full_name: canonicalSlug,
            url: `https://github.com/${canonicalSlug}`,
            counts: { decisions: 0, entities: 0, pull_requests: 0, commits: 0 },
            fixture: false,
          };
          try {
            const fetched = await fetchRepository(resultId);
            if (fetched) resolvedRepo = fetched;
          } catch {
            // Use fallback resolvedRepo if backend detail endpoint is still settling
          }
          if (onAddNewRepo) {
            onAddNewRepo(resolvedRepo);
          }
          onSelectRepo(resolvedRepo);
          setIngestJobId(null);
          setIngestStatus(null);
          setIngestRepo('');
          setIngestFiles('');
          onClose();
        } else if (status.status === 'failed') {
          clearPolling();
          setIngestJobId(null);
          setIngestError(status.error ?? 'Ingestion failed');
        }
      } catch (e) {
        console.error('Ingest poll error', e);
      }
    }, 3000);
    return clearPolling;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ingestJobId]);

  useEffect(() => clearPolling, [clearPolling]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Keep close button as the first focusable element so initial focus lands there
  // (p1-regressions.test.tsx contract).
  useEffect(() => {
    if (!isOpen) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    if (dialog) {
      const focusable = getFocusableElements(dialog);
      (focusable[0] ?? dialog).focus();
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;

      const node = dialogRef.current;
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

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus();
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const q = searchQuery.trim().toLowerCase();
  const filteredRepos = repositories.filter(
    (r) =>
      r.name.toLowerCase().includes(q) ||
      (r.owner && r.owner.toLowerCase().includes(q)) ||
      (r.full_name && r.full_name.toLowerCase().includes(q)) ||
      (r.scope && r.scope.toLowerCase().includes(q)),
  );

  const normalizedSlugPreview = (() => {
    const raw = ingestRepo.trim();
    if (!raw || !raw.includes('/')) return null;
    return raw
      .replace(/^https?:\/\/github\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/^\/+|\/+$/g, '');
  })();

  const handleStartIngest = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const repo = ingestRepo.trim();
    if (!repo || !repo.includes('/')) {
      setIngestError('Please enter a valid GitHub URL or owner/repo (e.g. pallets/flask)');
      return;
    }
    const parsedFiles = ingestFiles
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setIngestError(null);
    setIsSubmitting(true);
    try {
      const job = await startIngest(repo, {
        mode: ingestMode,
        files: parsedFiles,
      });
      setIngestJobId(job.job_id);
      setIngestStatus(job);
    } catch (e) {
      setIngestError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsSubmitting(false);
    }
  };

  const progressPct = ingestStatus ? Math.max(0, Math.min(100, ingestStatus.progress_pct)) : 0;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 sm:p-6">
      {/* Dual-theme translucent scrim */}
      <div
        className="fixed inset-0 transition-opacity backdrop-blur-md"
        style={{ backgroundColor: 'rgba(7, 8, 11, 0.56)' }}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="repository-selector-title"
        aria-describedby="repository-selector-description"
        tabIndex={-1}
        className="relative w-full max-w-2xl rounded-2xl overflow-hidden z-10 flex flex-col max-h-[86vh] border motion-safe:animate-[fadeInUp_0.18s_ease-out_both]"
        style={{
          backgroundColor: 'var(--surface-glass)',
          borderColor: 'var(--border-strong)',
          boxShadow: '0 32px 90px rgba(0, 0, 0, 0.36)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          color: 'var(--text)',
        }}
      >
        {/* Top copper/vermilion hairline */}
        <span
          aria-hidden="true"
          className="block h-[2px] w-full shrink-0"
          style={{
            background:
              'linear-gradient(90deg, var(--primary) 0%, var(--secondary) 70%, transparent 100%)',
          }}
        />

        {/* Header */}
        <div
          className="flex items-center justify-between px-6 py-4 border-b"
          style={{
            borderColor: 'var(--border)',
            backgroundColor: 'var(--surface-lowest)',
          }}
        >
          <div className="flex items-center gap-3">
            <div
              className="p-2.5 rounded-xl border"
              style={{
                backgroundColor: 'var(--primary-soft, rgba(224, 159, 90, 0.14))',
                borderColor: 'var(--primary)',
                color: 'var(--primary)',
              }}
            >
              <GitBranch className="w-4 h-4" />
            </div>
            <div>
              <h3
                id="repository-selector-title"
                className="text-base font-bold leading-snug tracking-tight"
                style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}
              >
                Select Target Repository
              </h3>
              <p
                id="repository-selector-description"
                className="text-xs mt-0.5"
                style={{ color: 'var(--text-muted)' }}
              >
                Choose an indexed repository or ingest a new GitHub target
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg border transition-opacity hover:opacity-80 cursor-pointer"
            style={{
              color: 'var(--text)',
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
            }}
            aria-label="Close repository selector"
            title="Close (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div
          className="flex items-center gap-1.5 px-6 py-3 border-b"
          style={{
            borderColor: 'var(--border)',
            backgroundColor: 'var(--surface)',
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('existing')}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors flex items-center gap-2 cursor-pointer"
            style={
              activeTab === 'existing'
                ? {
                    backgroundColor: 'var(--primary-soft, rgba(224, 159, 90, 0.14))',
                    borderColor: 'var(--primary)',
                    color: 'var(--text)',
                  }
                : {
                    backgroundColor: 'transparent',
                    borderColor: 'transparent',
                    color: 'var(--text-muted)',
                  }
            }
          >
            <Database
              className="w-3.5 h-3.5"
              style={{ color: activeTab === 'existing' ? 'var(--primary)' : 'var(--text-subtle)' }}
            />
            <span>Available Repositories</span>
            <span
              className="px-1.5 py-0.5 rounded-md font-mono text-[10px] tabular-nums"
              style={{
                backgroundColor:
                  activeTab === 'existing' ? 'var(--surface-lowest)' : 'var(--surface-raised)',
                color: activeTab === 'existing' ? 'var(--primary)' : 'var(--text-muted)',
              }}
            >
              {repositories.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('custom')}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors flex items-center gap-2 cursor-pointer"
            style={
              activeTab === 'custom'
                ? {
                    backgroundColor: 'var(--primary-soft, rgba(224, 159, 90, 0.14))',
                    borderColor: 'var(--primary)',
                    color: 'var(--text)',
                  }
                : {
                    backgroundColor: 'transparent',
                    borderColor: 'transparent',
                    color: 'var(--text-muted)',
                  }
            }
          >
            <Plus
              className="w-3.5 h-3.5"
              style={{ color: activeTab === 'custom' ? 'var(--primary)' : 'var(--text-subtle)' }}
            />
            <span>Add / Ingest Repository</span>
          </button>
        </div>

        {/* Content Body */}
        {activeTab === 'existing' ? (
          <div className="p-6 flex flex-col gap-4 overflow-y-auto">
            {/* Search Input */}
            <div className="relative flex items-center">
              <Search
                className="w-4 h-4 absolute left-3.5 pointer-events-none"
                style={{ color: 'var(--text-subtle)' }}
              />
              <input
                type="text"
                placeholder="Filter by name, owner, or scope..."
                aria-label="Filter repositories"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="dev-input w-full pl-10 pr-20 py-2.5 rounded-xl text-xs font-mono"
                style={{
                  backgroundColor: 'var(--surface-lowest)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                }}
              />
              <div className="absolute right-3 flex items-center gap-1.5">
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="p-1 rounded-md transition-opacity hover:opacity-80 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
                {searchQuery && (
                  <span
                    className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded"
                    style={{
                      backgroundColor: 'var(--primary-soft, rgba(224, 159, 90, 0.14))',
                      color: 'var(--primary)',
                    }}
                  >
                    {filteredRepos.length}
                  </span>
                )}
              </div>
            </div>

            {/* Repositories List */}
            <div className="space-y-2.5">
              {filteredRepos.length === 0 ? (
                <div
                  className="flex flex-col items-center justify-center py-10 px-4 text-center rounded-xl border"
                  style={{
                    backgroundColor: 'var(--surface-lowest)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <Search className="w-5 h-5 mb-2.5" style={{ color: 'var(--text-subtle)' }} />
                  <p className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
                    No repositories match "{searchQuery}"
                  </p>
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="mt-3 text-[11px] font-medium px-3 py-1.5 rounded-lg border transition-colors cursor-pointer"
                      style={{
                        borderColor: 'var(--primary)',
                        color: 'var(--primary)',
                        backgroundColor: 'var(--surface)',
                      }}
                    >
                      Clear filter
                    </button>
                  )}
                </div>
              ) : (
                filteredRepos.map((repo) => {
                  const isSelected = selectedRepo?.id === repo.id;
                  return (
                    <div
                      key={repo.id}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      aria-label={`${isSelected ? 'Selected repository' : 'Select repository'} ${repo.name}`}
                      onClick={() => {
                        onSelectRepo(repo);
                        onClose();
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
                          event.preventDefault();
                          onSelectRepo(repo);
                          onClose();
                        }
                      }}
                      className="group relative p-4 rounded-xl border transition-colors cursor-pointer"
                      style={
                        isSelected
                          ? {
                              backgroundColor: 'var(--primary-soft, rgba(224, 159, 90, 0.12))',
                              borderColor: 'var(--primary)',
                            }
                          : {
                              backgroundColor: 'var(--surface)',
                              borderColor: 'var(--border)',
                            }
                      }
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-2 flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {isSelected && (
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{
                                  backgroundColor: 'var(--primary)',
                                  boxShadow: '0 0 8px var(--primary)',
                                }}
                                aria-hidden="true"
                              />
                            )}
                            <span
                              className="font-mono text-sm font-semibold truncate"
                              style={{ color: 'var(--text)' }}
                            >
                              {repo.owner && !repo.name.includes('/') ? (
                                <>
                                  <span style={{ color: 'var(--text-subtle)', fontWeight: 400 }}>
                                    {repo.owner}/
                                  </span>
                                  {repo.name}
                                </>
                              ) : (
                                repo.name
                              )}
                            </span>
                            {isSelected && (
                              <span
                                className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md border"
                                style={{
                                  color: 'var(--secondary)',
                                  backgroundColor: 'var(--secondary-soft, rgba(58, 209, 197, 0.1))',
                                  borderColor: 'var(--secondary)',
                                }}
                              >
                                <Check className="w-3 h-3" /> Selected
                              </span>
                            )}
                            {repo.fixture && (
                              <span
                                className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border"
                                style={{
                                  color: 'var(--amber)',
                                  backgroundColor: 'var(--amber-soft, transparent)',
                                  borderColor: 'var(--amber-border, var(--border))',
                                }}
                              >
                                fixture
                              </span>
                            )}
                          </div>

                          {repo.scope && (
                            <p className="text-xs line-clamp-1" style={{ color: 'var(--text-muted)' }}>
                              {repo.scope}
                            </p>
                          )}

                          {/* Metric Chips */}
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] font-mono tabular-nums">
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border"
                              style={{
                                backgroundColor: 'var(--surface-lowest)',
                                borderColor: 'var(--border)',
                                color: 'var(--text)',
                              }}
                            >
                              <ShieldCheck className="w-3 h-3" style={{ color: 'var(--secondary)' }} />
                              <span>{repo.counts.decisions}</span>
                              <span style={{ color: 'var(--text-subtle)' }}>decisions</span>
                            </span>
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border"
                              style={{
                                backgroundColor: 'var(--surface-lowest)',
                                borderColor: 'var(--border)',
                                color: 'var(--text)',
                              }}
                            >
                              <FileCode className="w-3 h-3" style={{ color: 'var(--primary)' }} />
                              <span>{repo.counts.entities}</span>
                              <span style={{ color: 'var(--text-subtle)' }}>entities</span>
                            </span>
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border"
                              style={{
                                backgroundColor: 'var(--surface-lowest)',
                                borderColor: 'var(--border)',
                                color: 'var(--text)',
                              }}
                            >
                              <GitPullRequest className="w-3 h-3" style={{ color: 'var(--secondary)' }} />
                              <span>{repo.counts.pull_requests}</span>
                              <span style={{ color: 'var(--text-subtle)' }}>PRs</span>
                            </span>
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border"
                              style={{
                                backgroundColor: 'var(--surface-lowest)',
                                borderColor: 'var(--border)',
                                color: 'var(--text)',
                              }}
                            >
                              <GitCommit className="w-3 h-3" style={{ color: 'var(--text-muted)' }} />
                              <span>{repo.counts.commits}</span>
                              <span style={{ color: 'var(--text-subtle)' }}>commits</span>
                            </span>
                          </div>
                        </div>

                        {repo.url && (
                          <a
                            href={repo.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => e.stopPropagation()}
                            className="p-2 rounded-lg transition-colors shrink-0 border"
                            style={{
                              color: isSelected ? 'var(--text)' : 'var(--text-muted)',
                              backgroundColor: isSelected ? 'var(--surface-lowest)' : 'transparent',
                              borderColor: isSelected ? 'var(--primary)' : 'transparent',
                            }}
                            title="Open repository in GitHub"
                            aria-label={`Open ${repo.name} on GitHub`}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleStartIngest} className="p-6 space-y-5 overflow-y-auto">
            <div>
              <label
                htmlFor="ingest-repo-input"
                className="flex items-center justify-between text-xs font-semibold mb-1.5"
                style={{ color: 'var(--text)' }}
              >
                <span>GitHub Repository URL or owner/repo</span>
                {normalizedSlugPreview && (
                  <span
                    className="font-mono text-[10px] font-medium px-1.5 py-0.5 rounded"
                    style={{
                      backgroundColor: 'var(--primary-soft, rgba(224, 159, 90, 0.14))',
                      color: 'var(--primary)',
                    }}
                  >
                    {normalizedSlugPreview}
                  </span>
                )}
              </label>
              <input
                id="ingest-repo-input"
                type="text"
                placeholder="https://github.com/pallets/flask or pallets/flask"
                value={ingestRepo}
                onChange={(e) => {
                  setIngestRepo(e.target.value);
                  setIngestError(null);
                }}
                disabled={isSubmitting || !!ingestJobId}
                className="dev-input w-full px-3.5 py-2.5 rounded-xl text-xs font-mono disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--surface-lowest)',
                  borderColor: ingestError ? 'var(--rose)' : 'var(--border)',
                  color: 'var(--text)',
                }}
              />
            </div>

            <div>
              <span className="block text-xs font-semibold mb-2" style={{ color: 'var(--text)' }}>
                Scan Depth
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={isSubmitting || !!ingestJobId}
                  onClick={() => setIngestMode('quick')}
                  className="p-3.5 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-60"
                  style={
                    ingestMode === 'quick'
                      ? {
                          backgroundColor: 'var(--primary-soft, rgba(224, 159, 90, 0.14))',
                          borderColor: 'var(--primary)',
                        }
                      : {
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                        }
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 text-xs font-semibold"
                      style={{ color: 'var(--text)' }}
                    >
                      <Zap className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
                      Quick Start
                    </span>
                    <span
                      className="font-mono text-[10px] px-1.5 py-0.5 rounded"
                      style={{
                        backgroundColor: 'var(--surface-lowest)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      ~30–45s
                    </span>
                  </div>
                  <p className="text-[11px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
                    Top 8 hotspot files · 25 high-signal PRs
                  </p>
                </button>

                <button
                  type="button"
                  disabled={isSubmitting || !!ingestJobId}
                  onClick={() => setIngestMode('deep')}
                  className="p-3.5 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-60"
                  style={
                    ingestMode === 'deep'
                      ? {
                          backgroundColor: 'var(--primary-soft, rgba(224, 159, 90, 0.14))',
                          borderColor: 'var(--primary)',
                        }
                      : {
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                        }
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 text-xs font-semibold"
                      style={{ color: 'var(--text)' }}
                    >
                      <Layers className="w-3.5 h-3.5" style={{ color: 'var(--secondary)' }} />
                      Deep Scan
                    </span>
                    <span
                      className="font-mono text-[10px] px-1.5 py-0.5 rounded"
                      style={{
                        backgroundColor: 'var(--surface-lowest)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      full history
                    </span>
                  </div>
                  <p className="text-[11px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
                    Top 20 files · up to 200 PRs
                  </p>
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="ingest-files-input"
                className="block text-xs font-semibold mb-1.5"
                style={{ color: 'var(--text)' }}
              >
                Target Files{' '}
                <span className="font-normal" style={{ color: 'var(--text-subtle)' }}>
                  (optional — blank enables auto-discovery)
                </span>
              </label>
              <input
                id="ingest-files-input"
                type="text"
                placeholder="src/core/router.py, src/auth/session.py"
                value={ingestFiles}
                onChange={(e) => setIngestFiles(e.target.value)}
                disabled={isSubmitting || !!ingestJobId}
                className="dev-input w-full px-3.5 py-2.5 rounded-xl text-xs font-mono disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--surface-lowest)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                }}
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <p className="text-[11px]" style={{ color: 'var(--text-subtle)' }}>
                Extracts verified quotes and temporal supersession chains automatically.
              </p>
              <button
                type="submit"
                disabled={isSubmitting || !!ingestJobId || !ingestRepo.trim()}
                className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl border transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                style={{
                  backgroundColor: 'var(--primary)',
                  borderColor: 'var(--primary)',
                  color: 'var(--accent-contrast)',
                }}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Starting…</span>
                  </>
                ) : ingestJobId ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Analyzing…</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {ingestMode === 'quick'
                        ? 'Quick Analyze Repository'
                        : 'Deep Analyze Repository'}
                    </span>
                  </>
                )}
              </button>
            </div>

            {ingestError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3 rounded-xl border text-xs font-mono"
                style={{
                  backgroundColor: 'var(--rose-soft, rgba(251, 113, 133, 0.1))',
                  borderColor: 'var(--rose-border, var(--rose))',
                  color: 'var(--rose)',
                }}
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{ingestError}</span>
              </div>
            )}

            {ingestStatus && ingestStatus.status !== 'failed' && (
              <div
                className="space-y-3.5 p-4 rounded-xl border"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: ingestStatus.status === 'done' ? 'var(--secondary)' : 'var(--primary)',
                }}
              >
                <div className="flex justify-between items-center text-xs font-mono">
                  <span className="inline-flex items-center gap-2 font-medium" style={{ color: 'var(--text)' }}>
                    {ingestStatus.status === 'done' ? (
                      <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--secondary)' }} />
                    ) : (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: 'var(--primary)' }} />
                    )}
                    <span>{ingestStatus.phase ?? ingestStatus.status}</span>
                  </span>
                  <span className="tabular-nums font-semibold" style={{ color: 'var(--primary)' }}>
                    {progressPct}%
                  </span>
                </div>

                <div
                  className="w-full rounded-full h-2 overflow-hidden"
                  style={{ backgroundColor: 'var(--surface-lowest)' }}
                >
                  <div
                    className="h-2 rounded-full transition-all duration-500"
                    style={{
                      width: `${progressPct}%`,
                      backgroundColor:
                        ingestStatus.status === 'done' ? 'var(--secondary)' : 'var(--primary)',
                    }}
                  />
                </div>

                <div className="grid grid-cols-5 gap-1.5 pt-0.5">
                  {INGEST_STEPS.map((step) => {
                    const reached =
                      ingestStatus.status === 'done' || progressPct >= step.threshold;
                    return (
                      <div key={step.key} className="flex flex-col items-center gap-1">
                        <span
                          className="w-full h-1 rounded-full transition-colors duration-300"
                          style={{
                            backgroundColor:
                              ingestStatus.status === 'done'
                                ? 'var(--secondary)'
                                : reached
                                  ? 'var(--primary)'
                                  : 'var(--border)',
                          }}
                        />
                        <span
                          className="text-[10px] font-mono"
                          style={{
                            color: reached ? 'var(--text)' : 'var(--text-subtle)',
                          }}
                        >
                          {step.label}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {ingestStatus.status === 'done' && (
                  <p className="text-xs font-mono font-medium" style={{ color: 'var(--secondary)' }}>
                    Done! Loading repository…
                  </p>
                )}
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
