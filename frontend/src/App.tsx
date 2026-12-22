import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { AlertTriangle, FlaskConical, RefreshCw, X, ServerOff, Compass } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { Sidebar, type AppTab } from './components/Sidebar';
import { Hero } from './components/Hero';
import { Footer } from './components/Footer';
import { Logo } from './components/Logo';
import { StrataBackdrop } from './components/StrataBackdrop';
import { CommandPalette } from './components/CommandPalette';
import { RepositorySelectorModal } from './components/RepositorySelectorModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useTheme } from './lib/theme';
import type { Repository, QuestionContext, AskResponse } from './types';
import { fetchRepositories, fetchHealth } from './services/api';

const IntelligenceWorkspace = lazy(() =>
  import('./components/IntelligenceWorkspace').then((m) => ({ default: m.IntelligenceWorkspace })),
);
const DecisionHistoryView = lazy(() =>
  import('./components/DecisionHistoryView').then((m) => ({ default: m.DecisionHistoryView })),
);
const RepositoryStatusView = lazy(() =>
  import('./components/RepositoryStatusView').then((m) => ({ default: m.RepositoryStatusView })),
);
const GraphExplorerView = lazy(() =>
  import('./components/GraphExplorerView').then((m) => ({ default: m.GraphExplorerView })),
);
const FileDecisionBriefView = lazy(() =>
  import('./components/FileDecisionBriefView').then((m) => ({ default: m.FileDecisionBriefView })),
);
const McpServerView = lazy(() =>
  import('./components/McpServerView').then((m) => ({ default: m.McpServerView })),
);

function RouteLoadingFallback() {
  return (
    <div className="flex flex-1 flex-col gap-4 p-8 max-w-5xl w-full mx-auto" aria-busy="true" aria-label="Loading view">
      <div className="skeleton-shimmer h-8 w-56 rounded-lg" />
      <div className="skeleton-shimmer h-24 w-full rounded-xl" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="skeleton-shimmer h-32 rounded-xl" />
        <div className="skeleton-shimmer h-32 rounded-xl" />
        <div className="skeleton-shimmer h-32 rounded-xl" />
      </div>
    </div>
  );
}

const PAGE_CLASS_BY_TAB: Record<AppTab, string> = {
  home: 'cw-landing',
  workspace: 'cw-investigate-page',
  decisions: 'cw-decisions-page',
  file: 'cw-file-page',
  status: 'cw-status-page',
  graph: 'cw-graph-page',
  mcp: 'cw-mcp-page',
};

function repoPathForTab(tab: AppTab, repoId: string): string {
  const encoded = encodeURIComponent(repoId);
  switch (tab) {
    case 'decisions':
      return `/r/${encoded}/decisions`;
    case 'status':
      return `/r/${encoded}/status`;
    case 'graph':
      return `/r/${encoded}/graph`;
    case 'file':
      return `/r/${encoded}/file`;
    case 'mcp':
      return `/r/${encoded}/mcp`;
    case 'workspace':
    default:
      return `/r/${encoded}`;
  }
}

function makeStubRepo(repoId: string): Repository {
  return {
    id: repoId,
    name: repoId,
    url: `https://github.com/${repoId}`,
    counts: { decisions: 0, entities: 0, pull_requests: 0, commits: 0 },
    fixture: false,
  };
}

export function App() {
  const { theme, toggleTheme } = useTheme();
  const [currentTab, setCurrentTab] = useState<AppTab>('home');
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const repositoriesRef = useRef<Repository[]>([]);
  const [selectedRepo, setSelectedRepo] = useState<Repository | null>(null);
  const selectedRepoRef = useRef<Repository | null>(null);

  useEffect(() => {
    repositoriesRef.current = repositories;
  }, [repositories]);

  useEffect(() => {
    selectedRepoRef.current = selectedRepo;
  }, [selectedRepo]);
  const [repoLoadError, setRepoLoadError] = useState<string | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [healthDataSource, setHealthDataSource] = useState<string | null>(null);
  const [dismissedDataSourceBanner, setDismissedDataSourceBanner] = useState(false);
  const [dismissedFixtureRepoId, setDismissedFixtureRepoId] = useState<string | null>(null);
  const [questionContext, setQuestionContext] = useState<QuestionContext | null>(null);
  const [workspaceQuestion, setWorkspaceQuestion] = useState<string | undefined>();
  const [isSelectorOpen, setIsSelectorOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    const saved = localStorage.getItem('codewhy_sidebar_open');
    return saved === 'true';
  });

  // Global Cmd+K / Ctrl+K shortcut for Command Palette
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((prev) => {
      const next = !prev;
      localStorage.setItem('codewhy_sidebar_open', String(next));
      return next;
    });
  }, []);

  const [isNotFound, setIsNotFound] = useState(false);

  // Parse repository routes, including file-level brief and MCP server view.
  const parseUrlRoute = useCallback((): { tab: AppTab; repoId: string | null; notFound?: boolean } => {
    const path = window.location.pathname;
    if (path === '/' || path === '') {
      return { tab: 'home', repoId: null };
    }
    if (!path.startsWith('/r/')) {
      return { tab: 'home', repoId: null, notFound: true };
    }
    const sub = path.slice(3);
    const segmentMatch = sub.match(/^(.+?)\/(decisions|status|graph|investigate|file|mcp)\/?$/);
    if (segmentMatch) {
      const idFromUrl = decodeURIComponent(segmentMatch[1]).replace(/\/+$/, '');
      const segment = segmentMatch[2];
      if (idFromUrl) {
        const tab: AppTab = segment === 'investigate' ? 'workspace' : (segment as AppTab);
        return { tab, repoId: idFromUrl };
      }
    }
    const idFromUrl = decodeURIComponent(sub).replace(/\/+$/, '');
    if (idFromUrl) {
      return { tab: 'workspace', repoId: idFromUrl };
    }
    return { tab: 'home', repoId: null, notFound: true };
  }, []);

  // Update URL history when switching tabs or repo
  const navigateToTab = useCallback(
    (tab: AppTab, repo?: Repository | null, nextQuestion?: string) => {
      setIsNotFound(false);
      if (tab === 'workspace') {
        if (nextQuestion !== undefined) {
          setWorkspaceQuestion(nextQuestion);
        }
      } else {
        setWorkspaceQuestion(undefined);
      }

      setCurrentTab(tab);
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        try {
          window.scrollTo({ top: 0, behavior: 'auto' });
        } catch {
          // Ignore scrollTo errors in non-visual test environments.
        }
      }
      const targetRepo = repo || selectedRepo;
      if (tab === 'home') {
        if (window.location.pathname !== '/') {
          window.history.pushState(null, '', '/');
        }
      } else if (targetRepo) {
        const newUrl = repoPathForTab(tab, targetRepo.id);
        if (window.location.pathname !== newUrl) {
          window.history.pushState(null, '', newUrl);
        }
      }
    },
    [selectedRepo]
  );

  const applyLoadedData = useCallback(
    (
      repoItems: Repository[],
      dataSource: string | undefined,
      route: { tab: AppTab; repoId: string | null; notFound?: boolean }
    ) => {
      if (dataSource) {
        setHealthDataSource(dataSource);
      }
      if (repoItems.length > 0) {
        setRepositories(repoItems);
      } else {
        setRepoLoadError('The API returned no repositories.');
        return;
      }

      setIsNotFound(Boolean(route.notFound));
      if (route.tab !== 'home' && route.repoId) {
        const foundInLoaded = repoItems.find((r) => r.id === route.repoId);
        setSelectedRepo(foundInLoaded ?? makeStubRepo(route.repoId));
        setCurrentTab(route.tab);
      } else {
        const savedRepoId = localStorage.getItem('codewhy_selected_repo');
        const found = savedRepoId ? repoItems.find((r) => r.id === savedRepoId) : null;
        setSelectedRepo(found ?? repoItems[0]);
        setCurrentTab('home');
      }
    },
    []
  );

  const loadData = useCallback(async () => {
    const route = parseUrlRoute();
    setRepoLoadError(null);
    setIsRetrying(true);
    try {
      const [repoData, healthResult] = await Promise.all([
        fetchRepositories(),
        fetchHealth().catch(() => ({ health: null, latencyMs: 0, isConnected: false })),
      ]);
      applyLoadedData(repoData.items, healthResult?.health?.data_source, route);
    } catch {
      setRepoLoadError('The API is not reachable. Check that the backend is running.');
    } finally {
      setIsRetrying(false);
    }
  }, [applyLoadedData, parseUrlRoute]);

  // Initial Data & Route setup + popstate listener
  useEffect(() => {
    let cancelled = false;
    const route = parseUrlRoute();

    Promise.all([
      fetchRepositories(),
      fetchHealth().catch(() => ({ health: null, latencyMs: 0, isConnected: false })),
    ])
      .then(([repoData, healthResult]) => {
        if (cancelled) return;
        applyLoadedData(repoData.items, healthResult?.health?.data_source, route);
      })
      .catch(() => {
        if (cancelled) return;
        setRepoLoadError('The API is not reachable. Check that the backend is running.');
      });

    const handlePopState = () => {
      const r = parseUrlRoute();
      if (r.repoId) {
        const matched = repositoriesRef.current.find((repo) => repo.id === r.repoId);
        const nextRepo = matched ?? makeStubRepo(r.repoId);
        if (selectedRepoRef.current?.id !== nextRepo.id) {
          setQuestionContext(null);
          setWorkspaceQuestion(undefined);
        }
        setSelectedRepo(nextRepo);
      }
      setIsNotFound(Boolean(r.notFound));
      if (r.tab !== 'workspace') {
        setWorkspaceQuestion(undefined);
      }
      if (r.tab !== 'home' && r.repoId) {
        setCurrentTab(r.tab);
      } else {
        setCurrentTab('home');
      }
    };
    window.addEventListener('popstate', handlePopState);

    return () => {
      cancelled = true;
      window.removeEventListener('popstate', handlePopState);
    };
  }, [applyLoadedData, parseUrlRoute]);

  const handleSelectRepo = (repo: Repository) => {
    if (selectedRepo?.id !== repo.id) {
      setQuestionContext(null);
      setWorkspaceQuestion(undefined);
    }
    setSelectedRepo(repo);
    localStorage.setItem('codewhy_selected_repo', repo.id);
    if (currentTab !== 'home') {
      const nextPath = repoPathForTab(currentTab, repo.id);
      if (window.location.pathname !== nextPath) {
        window.history.pushState(null, '', nextPath);
      }
    }
  };

  const handleAddNewRepo = (newRepo: Repository) => {
    setRepositories((prev) => [newRepo, ...prev.filter((r) => r.id !== newRepo.id)]);
    handleSelectRepo(newRepo);
    if (currentTab === 'home') {
      navigateToTab('workspace', newRepo);
    }
  };

  const handleQuestionAnswered = (question: string, response: AskResponse) => {
    if (!selectedRepo) return;
    setQuestionContext({ repositoryId: selectedRepo.id, question, response });
  };

  if (repoLoadError) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-6"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          backgroundImage:
            'radial-gradient(ellipse 65% 45% at 50% 30%, rgba(155, 114, 229, 0.12) 0%, transparent 70%)',
          color: 'var(--text)',
        }}
      >
        <div className="dev-card max-w-md w-full p-8 text-center animate-fade-in-up">
          <div className="flex justify-center mb-5">
            <Logo size="md" showTagline={false} />
          </div>
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--rose-border)] bg-[var(--rose-soft)] text-[var(--rose-text)]">
            <ServerOff className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-bold tracking-tight text-[var(--text)] mb-2">
            Unable to reach CodeWhy API
          </h1>
          <p className="text-sm text-[var(--text-muted)] leading-relaxed mb-5">
            {repoLoadError}
          </p>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-lowest)] px-3.5 py-2.5 text-left font-mono text-[11px] text-[var(--text-muted)] mb-6">
            <span className="text-[var(--text-subtle)] select-none">$ </span>
            <span className="text-[var(--primary-light)]">uvicorn app.main:app --app-dir backend --port 8000</span>
          </div>
          <button
            type="button"
            onClick={() => loadData()}
            disabled={isRetrying}
            className="dev-btn-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm w-full cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${isRetrying ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isRetrying ? 'Connecting…' : 'Retry Connection'}</span>
          </button>
        </div>
      </div>
    );
  }

  const pageClass = PAGE_CLASS_BY_TAB[currentTab];
  const showDataSourceBanner = Boolean(
    healthDataSource && healthDataSource !== 'graph' && !dismissedDataSourceBanner
  );
  const showFixtureBanner = Boolean(
    selectedRepo?.fixture && dismissedFixtureRepoId !== selectedRepo.id
  );

  return (
    <div
      className={`relative min-h-screen flex flex-col font-sans ${pageClass}`}
      style={{
        backgroundColor: 'transparent',
        color: 'var(--text)',
      }}
    >
      <StrataBackdrop variant={currentTab === 'home' ? 'hero' : 'app'} />

      <Navbar
        variant="landing"
        onSelectTab={(tab) => navigateToTab(tab)}
        selectedRepo={selectedRepo}
        onOpenRepoSelector={() => setIsSelectorOpen(true)}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={toggleSidebar}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
      />

      {showDataSourceBanner && (
        <div
          data-testid="data-source-banner"
          className="relative w-full flex items-center justify-center gap-2 px-4 py-1 text-[11px] font-mono border-b z-20 backdrop-blur-md"
          style={{
            backgroundColor: 'var(--amber-soft)',
            borderColor: 'var(--amber-border)',
            color: 'var(--amber-text)',
          }}
          role="alert"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="font-medium tracking-wide">
            Not running on the real graph, results may differ
          </span>
          <button
            type="button"
            onClick={() => setDismissedDataSourceBanner(true)}
            className="ml-1 rounded p-0.5 text-[var(--amber-text)] opacity-75 hover:opacity-100 hover:bg-[var(--amber-soft)] transition-all cursor-pointer"
            aria-label="Dismiss data source warning"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {showFixtureBanner && (
        <div
          data-testid="fixture-banner"
          className="relative w-full flex items-center justify-center gap-2 px-4 py-1 text-[11px] font-mono border-b z-20 backdrop-blur-md"
          style={{
            backgroundColor: 'var(--primary-soft)',
            borderColor: 'var(--primary-border)',
            color: 'var(--primary-text)',
          }}
          role="alert"
        >
          <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="font-medium tracking-wide">
            SAMPLE DATA, NOT REAL HISTORY
          </span>
          <button
            type="button"
            onClick={() => setDismissedFixtureRepoId(selectedRepo?.id ?? null)}
            className="ml-1 rounded p-0.5 text-[var(--primary-text)] opacity-75 hover:opacity-100 hover:bg-[var(--primary-soft)] transition-all cursor-pointer"
            aria-label="Dismiss sample data warning"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="relative flex flex-1 min-h-0">
        <Sidebar
          variant="landing"
          currentTab={currentTab}
          onSelectTab={(tab) => navigateToTab(tab)}
          isOpen={sidebarOpen}
          onToggle={toggleSidebar}
        />

        {/* Main Content Area */}
        <main
          className="flex-1 flex flex-col min-w-0"
          style={{ backgroundColor: 'transparent' }}
        >
          <ErrorBoundary resetKey={`${currentTab}:${selectedRepo?.id ?? ''}:${isNotFound}`}>
            <Suspense fallback={<RouteLoadingFallback />}>
              {isNotFound ? (
                <div className="flex flex-1 items-center justify-center p-8">
                  <div
                    className="w-full max-w-md rounded-2xl border p-8 text-center backdrop-blur-xl"
                    style={{
                      backgroundColor: 'var(--surface-glass)',
                      borderColor: 'var(--border-strong)',
                    }}
                  >
                    <div
                      className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl border"
                      style={{
                        backgroundColor: 'var(--primary-soft)',
                        borderColor: 'var(--primary-border)',
                        color: 'var(--primary)',
                      }}
                    >
                      <Compass className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <p
                      className="font-mono text-[10px] uppercase tracking-[0.18em]"
                      style={{ color: 'var(--text-subtle)' }}
                    >
                      404 · Route Not Found
                    </p>
                    <h1
                      className="mt-2 text-2xl font-bold tracking-tight"
                      style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}
                    >
                      This stratum doesn’t exist.
                    </h1>
                    <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      No view is registered at <code className="font-mono">{window.location.pathname}</code>.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigateToTab('home')}
                      className="dev-btn-primary mt-6 inline-flex items-center justify-center px-5 py-2.5 text-xs font-semibold cursor-pointer"
                    >
                      Back to Overview
                    </button>
                  </div>
                </div>
              ) : currentTab === 'home' ? (
                <Hero
                  repositories={repositories}
                  selectedRepo={selectedRepo}
                  onSelectRepo={handleSelectRepo}
                  onNavigateToWorkspace={(question?: string) => {
                    navigateToTab('workspace', undefined, question);
                  }}
                />
              ) : currentTab === 'workspace' ? (
                <IntelligenceWorkspace
                  selectedRepo={selectedRepo}
                  onQuestionAnswered={handleQuestionAnswered}
                  initialQuestion={workspaceQuestion}
                />
              ) : currentTab === 'decisions' ? (
                <DecisionHistoryView
                  selectedRepo={selectedRepo}
                  questionContext={questionContext}
                  onAskQuestion={() => navigateToTab('workspace')}
                />
              ) : currentTab === 'graph' ? (
                <GraphExplorerView
                  selectedRepo={selectedRepo}
                  questionContext={questionContext}
                  onAskQuestion={() => navigateToTab('workspace')}
                />
              ) : currentTab === 'file' ? (
                <FileDecisionBriefView
                  key={selectedRepo?.id}
                  selectedRepo={selectedRepo}
                />
              ) : currentTab === 'mcp' ? (
                <McpServerView
                  selectedRepo={selectedRepo}
                />
              ) : (
                <RepositoryStatusView
                  selectedRepo={selectedRepo}
                />
              )}
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      <RepositorySelectorModal
        isOpen={isSelectorOpen}
        onClose={() => setIsSelectorOpen(false)}
        repositories={repositories}
        selectedRepo={selectedRepo}
        onSelectRepo={handleSelectRepo}
        onAddNewRepo={handleAddNewRepo}
      />

      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        repositories={repositories}
        selectedRepo={selectedRepo}
        onSelectRepo={handleSelectRepo}
        onNavigate={(tab) => navigateToTab(tab)}
        onRunQuestion={(question) => navigateToTab('workspace', undefined, question)}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenRepoSelector={() => setIsSelectorOpen(true)}
      />

      {currentTab !== 'home' && <div className="relative"><Footer /></div>}
    </div>
  );
}

export default App;
