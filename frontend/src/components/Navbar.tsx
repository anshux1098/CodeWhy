import React from 'react';
import { Logo } from './Logo';
import type { Repository } from '../types';
import type { AppTab } from './Sidebar';
import type { CodeWhyTheme } from '../lib/theme';
import { branchFromScope } from '../lib/repoBranch';
import {
  GitBranch,
  ChevronDown,
  Menu,
  X,
  Search,
  Sun,
  Moon,
  Layers,
} from 'lucide-react';

interface NavbarProps {
  variant?: 'default' | 'landing';
  onSelectTab: (tab: AppTab) => void;
  selectedRepo: Repository | null;
  onOpenRepoSelector: () => void;
  sidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  theme?: CodeWhyTheme;
  onToggleTheme?: () => void;
  onOpenCommandPalette?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onSelectTab,
  selectedRepo,
  onOpenRepoSelector,
  sidebarOpen = false,
  onToggleSidebar,
  theme = 'obsidian',
  onToggleTheme,
  onOpenCommandPalette,
}) => {
  const branch = branchFromScope(selectedRepo?.scope);
  const isPaper = theme === 'paper';

  return (
    <header className="cw-navbar-landing sticky top-0 z-30 w-full flex items-center justify-between px-3.5 sm:px-5 gap-2.5 sm:gap-4">
      <div className="flex items-center gap-2.5 min-w-0">
        {onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] hover:border-[var(--border-strong)] transition-colors cursor-pointer shrink-0"
            aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={sidebarOpen}
          >
            {sidebarOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        )}
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="cursor-pointer shrink-0 rounded-lg focus-visible:outline-2"
          aria-label="CodeWhy home"
        >
          <Logo size="sm" />
        </button>
      </div>

      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        {/* Active repository selector pill */}
        <button
          type="button"
          onClick={onOpenRepoSelector}
          className="cw-repo-pill flex min-w-0 items-center gap-2 px-2.5 py-1.5 cursor-pointer"
          title={`Active repository: ${selectedRepo?.name || 'None selected'}${branch ? ` (${branch})` : ''}`}
          aria-label={`Select repository. Current: ${selectedRepo?.name || 'None selected'}`}
        >
          <span
            className="inline-flex rounded-full h-2 w-2 shrink-0"
            aria-hidden="true"
            style={{
              backgroundColor: selectedRepo
                ? selectedRepo.fixture
                  ? 'var(--amber)'
                  : 'var(--emerald)'
                : 'var(--text-subtle)',
            }}
          />
          <GitBranch className="w-3.5 h-3.5 shrink-0 hidden sm:block text-[var(--secondary-text)]" aria-hidden="true" />
          <span className="block max-w-[104px] truncate sm:max-w-[175px] font-semibold">
            {selectedRepo?.name || 'No repo'}
          </span>
          {branch && (
            <span className="cw-branch text-[10.5px] hidden lg:inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--secondary-soft)] border border-[var(--secondary-border)]">
              {branch}
            </span>
          )}
          {selectedRepo?.fixture && (
            <span className="badge-amber text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded hidden sm:inline">
              sample
            </span>
          )}
          <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[var(--text-subtle)]" aria-hidden="true" />
        </button>

        {/* Command Palette Trigger (⌘K) */}
        {onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[9px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer shrink-0"
            aria-label="Open command palette"
            title="Search & commands (⌘K / Ctrl+K)"
          >
            <Search className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden md:inline text-[11px] font-medium">Search</span>
            <kbd className="hidden sm:inline-flex items-center font-mono text-[10px] px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--surface-lowest)] text-[var(--text-subtle)] leading-none">
              ⌘K
            </kbd>
          </button>
        )}

        {/* Dual-theme Toggle: Obsidian Strata ↔ Archival Paper */}
        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-[9px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--primary-text)] hover:border-[var(--primary-border)] hover:bg-[var(--primary-soft)] transition-colors cursor-pointer shrink-0"
            aria-label={isPaper ? 'Switch to Obsidian Strata theme' : 'Switch to Archival Paper theme'}
            title={isPaper ? 'Switch to Obsidian Strata (dark)' : 'Switch to Archival Paper (light)'}
            data-testid="theme-toggle"
          >
            {isPaper ? (
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span className="hidden xl:inline text-[11px] font-mono uppercase tracking-wider">
              {isPaper ? 'Obsidian' : 'Paper'}
            </span>
          </button>
        )}

        {/* Compact Switch Repo icon button on desktop */}
        <button
          type="button"
          onClick={onOpenRepoSelector}
          className="cw-switch-repo hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 cursor-pointer shrink-0"
          title="Switch or ingest repository"
        >
          <Layers className="w-3.5 h-3.5 text-[var(--primary)]" aria-hidden="true" />
          <span className="hidden lg:inline">Switch</span>
        </button>
      </div>
    </header>
  );
};
