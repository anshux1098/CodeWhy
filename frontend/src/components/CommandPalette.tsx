import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  Compass,
  CornerDownLeft,
  Cpu,
  FileCode2,
  FolderGit2,
  GitFork,
  Layers,
  Moon,
  Plus,
  Search,
  Sparkles,
  Sun,
  Terminal,
} from 'lucide-react';
import type { Repository } from '../types';
import type { AppTab } from './Sidebar';
import type { CodeWhyTheme } from '../lib/theme';

export interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  repositories: Repository[];
  selectedRepo: Repository | null;
  onSelectRepo: (repo: Repository) => void;
  onNavigate: (tab: AppTab) => void;
  onRunQuestion: (question: string) => void;
  theme: CodeWhyTheme;
  onToggleTheme: () => void;
  onOpenRepoSelector: () => void;
}

type CommandGroup =
  | 'Navigation'
  | 'Quick Investigations'
  | 'Switch Repository'
  | 'Appearance';

interface PaletteItem {
  id: string;
  group: CommandGroup;
  label: string;
  description?: string;
  hint?: string;
  keywords: string;
  icon: React.ElementType;
  isActiveRepo?: boolean;
  accent?: 'primary' | 'secondary';
  onSelect: () => void;
}

const GROUP_ORDER: CommandGroup[] = [
  'Navigation',
  'Quick Investigations',
  'Switch Repository',
  'Appearance',
];

const QUICK_INVESTIGATIONS: ReadonlyArray<{
  id: string;
  label: string;
  question: string;
  hint: string;
}> = [
  {
    id: 'prompt-retry',
    label: 'Trace retry & backoff reverts',
    question: 'Why was retry or backoff logic changed, and were any approaches reverted?',
    hint: 'Archeology',
  },
  {
    id: 'prompt-auth',
    label: 'Active auth & session rules',
    question: 'What active architectural decisions govern authentication and session handling?',
    hint: 'Active',
  },
  {
    id: 'prompt-superseded',
    label: 'Recently superseded decisions',
    question: 'Which decisions were superseded recently and what replaced them?',
    hint: 'Lineage',
  },
];

const NAV_ITEMS: ReadonlyArray<{
  tab: AppTab;
  label: string;
  description: string;
  hint: string;
  icon: React.ElementType;
  keywords: string;
}> = [
  {
    tab: 'home',
    label: 'Overview',
    description: 'Landing showcase & active decision strata',
    hint: '/overview',
    icon: Compass,
    keywords: 'home landing start dashboard overview',
  },
  {
    tab: 'workspace',
    label: 'Investigate',
    description: 'Ask grounded archeology questions with proof',
    hint: '/investigate',
    icon: Terminal,
    keywords: 'ask query chat workspace research duel investigate',
  },
  {
    tab: 'decisions',
    label: 'Decisions',
    description: 'Chronological ledger & supersession lineage',
    hint: '/decisions',
    icon: Layers,
    keywords: 'history timeline ledger adr records decisions',
  },
  {
    tab: 'file',
    label: 'Before You Change',
    description: 'File brief, why-blame & pre-flight impact',
    hint: '/brief',
    icon: FileCode2,
    keywords: 'file brief diff impact blame preflight change',
  },
  {
    tab: 'graph',
    label: 'Knowledge Graph',
    description: 'Interactive decision & entity relationship map',
    hint: '/graph',
    icon: GitFork,
    keywords: 'graph network map nodes edges relations',
  },
  {
    tab: 'status',
    label: 'Repo Status',
    description: 'Ingestion pipeline, trust scoreboard & sandbox',
    hint: '/status',
    icon: Activity,
    keywords: 'status health ingestion coverage pipeline telemetry',
  },
  {
    tab: 'mcp',
    label: 'MCP Server',
    description: 'IDE setup guides & live tool catalog',
    hint: '/mcp',
    icon: Cpu,
    keywords: 'mcp server cli cursor claude tools docs',
  },
];

const PALETTE_STYLES = `
@keyframes cwPaletteBackdropIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes cwPalettePanelIn {
  from {
    opacity: 0;
    transform: translate3d(0, -10px, 0) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

.cw-palette-backdrop {
  animation: cwPaletteBackdropIn 150ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.cw-palette-panel {
  animation: cwPalettePanelIn 190ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

@media (prefers-reduced-motion: reduce) {
  .cw-palette-backdrop,
  .cw-palette-panel {
    animation: none !important;
  }
}
`;

export const CommandPalette: React.FC<CommandPaletteProps> = (props) => {
  if (!props.isOpen) return null;
  return <CommandPaletteDialog {...props} />;
};

const CommandPaletteDialog: React.FC<CommandPaletteProps> = ({
  onClose,
  repositories,
  selectedRepo,
  onSelectRepo,
  onNavigate,
  onRunQuestion,
  theme,
  onToggleTheme,
  onOpenRepoSelector,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const listboxId = useId();

  const allItems = useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = [];

    for (const nav of NAV_ITEMS) {
      items.push({
        id: `nav-${nav.tab}`,
        group: 'Navigation',
        label: nav.label,
        description: nav.description,
        hint: nav.hint,
        keywords: `${nav.keywords} ${nav.label} ${nav.hint}`,
        icon: nav.icon,
        accent: 'primary',
        onSelect: () => {
          onNavigate(nav.tab);
          onClose();
        },
      });
    }

    for (const prompt of QUICK_INVESTIGATIONS) {
      items.push({
        id: prompt.id,
        group: 'Quick Investigations',
        label: prompt.label,
        description: prompt.question,
        hint: prompt.hint,
        keywords: `ask investigate prompt ${prompt.label} ${prompt.question}`,
        icon: Sparkles,
        accent: 'secondary',
        onSelect: () => {
          onRunQuestion(prompt.question);
          onClose();
        },
      });
    }

    for (const repo of repositories) {
      const displayName = repo.full_name || repo.name;
      const isCurrent = selectedRepo?.id === repo.id;
      items.push({
        id: `repo-${repo.id}`,
        group: 'Switch Repository',
        label: displayName,
        description: `${repo.counts.decisions} decisions · ${repo.counts.entities} entities`,
        hint: isCurrent ? 'Active' : undefined,
        keywords: `repo repository switch ${displayName} ${repo.name} ${repo.owner ?? ''}`,
        icon: FolderGit2,
        isActiveRepo: isCurrent,
        accent: isCurrent ? 'secondary' : 'primary',
        onSelect: () => {
          onSelectRepo(repo);
          onClose();
        },
      });
    }

    items.push({
      id: 'repo-add',
      group: 'Switch Repository',
      label: 'Add / Ingest Repository...',
      description: 'Connect or rebuild a local GitHub repository',
      hint: 'Modal',
      keywords: 'add ingest connect new clone repository modal',
      icon: Plus,
      accent: 'primary',
      onSelect: () => {
        onClose();
        onOpenRepoSelector();
      },
    });

    items.push({
      id: 'theme-toggle',
      group: 'Appearance',
      label: theme === 'obsidian' ? 'Switch to Archival Paper' : 'Switch to Obsidian Strata',
      description:
        theme === 'obsidian'
          ? 'Warm cotton paper, carbon ink & vermilion accents'
          : 'Volcanic dark ink, bone ivory & burnished copper accents',
      hint: theme === 'obsidian' ? 'Light' : 'Dark',
      keywords: `theme appearance mode light dark obsidian paper toggle switch`,
      icon: theme === 'obsidian' ? Sun : Moon,
      accent: 'primary',
      onSelect: () => {
        onToggleTheme();
        onClose();
      },
    });

    return items;
  }, [
    repositories,
    selectedRepo,
    theme,
    onNavigate,
    onRunQuestion,
    onSelectRepo,
    onOpenRepoSelector,
    onToggleTheme,
    onClose,
  ]);

  const filteredItems = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return allItems;
    const tokens = normalized.split(/\s+/).filter(Boolean);
    return allItems.filter((item) => {
      const haystack = `${item.group} ${item.label} ${item.description ?? ''} ${item.keywords}`.toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
  }, [allItems, query]);

  const groupedSections = useMemo(() => {
    const map = new Map<CommandGroup, Array<{ item: PaletteItem; flatIndex: number }>>();
    filteredItems.forEach((item, flatIndex) => {
      const existing = map.get(item.group);
      if (existing) {
        existing.push({ item, flatIndex });
      } else {
        map.set(item.group, [{ item, flatIndex }]);
      }
    });
    return GROUP_ORDER.filter((group) => map.has(group)).map((group) => ({
      group,
      entries: map.get(group) ?? [],
    }));
  }, [filteredItems]);

  const safeActiveIndex = filteredItems.length === 0 ? -1 : Math.min(activeIndex, filteredItems.length - 1);

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });

    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = prevOverflow;
      if (previousFocusRef.current && document.body.contains(previousFocusRef.current)) {
        previousFocusRef.current.focus();
      }
    };
  }, []);

  useEffect(() => {
    if (safeActiveIndex < 0) return;
    const activeItem = filteredItems[safeActiveIndex];
    if (!activeItem) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-cmd-id="${activeItem.id}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [safeActiveIndex, filteredItems]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }

    if (event.key === 'ArrowDown') {
      if (filteredItems.length === 0) return;
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filteredItems.length);
      return;
    }

    if (event.key === 'ArrowUp') {
      if (filteredItems.length === 0) return;
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filteredItems.length) % filteredItems.length);
      return;
    }

    if (event.key === 'Home') {
      if (filteredItems.length === 0) return;
      event.preventDefault();
      setActiveIndex(0);
      return;
    }

    if (event.key === 'End') {
      if (filteredItems.length === 0) return;
      event.preventDefault();
      setActiveIndex(filteredItems.length - 1);
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      if (safeActiveIndex >= 0 && filteredItems[safeActiveIndex]) {
        filteredItems[safeActiveIndex].onSelect();
      } else if (query.trim().length > 0) {
        onRunQuestion(query.trim());
        onClose();
      }
    }
  };

  const activeDescendantId =
    safeActiveIndex >= 0 && filteredItems[safeActiveIndex]
      ? `${listboxId}-opt-${filteredItems[safeActiveIndex].id}`
      : undefined;

  return (
    <div
      className="cw-palette-backdrop fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[11vh] sm:pt-[13vh]"
      style={{
        backgroundColor: 'var(--scrim)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      onKeyDown={handleKeyDown}
    >
      <style>{PALETTE_STYLES}</style>

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="cw-palette-panel flex w-full max-w-[640px] flex-col overflow-hidden rounded-2xl border"
        style={{
          backgroundColor: 'var(--surface-glass)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-popover)',
          backdropFilter: 'blur(24px) saturate(145%)',
          WebkitBackdropFilter: 'blur(24px) saturate(145%)',
          color: 'var(--text)',
        }}
      >
        {/* Search header */}
        <div
          className="flex items-center gap-3 border-b px-4 py-3.5"
          style={{ borderColor: 'var(--border)' }}
        >
          <Search
            className="h-4 w-4 shrink-0"
            style={{ color: 'var(--primary)' }}
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            placeholder="Jump to view, run an archeology query, or switch repo..."
            aria-label="Search commands"
            aria-autocomplete="list"
            aria-controls={listboxId}
            aria-activedescendant={activeDescendantId}
            role="combobox"
            aria-expanded="true"
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 bg-transparent text-[14.5px] outline-none placeholder:text-[var(--text-subtle)]"
            style={{ color: 'var(--text)' }}
          />
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 cursor-pointer rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider transition-colors hover:bg-[var(--surface-hover)]"
            style={{
              borderColor: 'var(--border)',
              color: 'var(--text-subtle)',
              backgroundColor: 'var(--surface-raised)',
            }}
            aria-label="Close command palette"
          >
            Esc
          </button>
        </div>

        {/* Grouped results */}
        <div
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label="Available commands"
          className="max-h-[min(60vh,460px)] overflow-y-auto overscroll-contain p-2"
        >
          {groupedSections.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
              <p className="text-[13px]" style={{ color: 'var(--text-muted)' }}>
                No matching commands for{' '}
                <span className="font-medium" style={{ color: 'var(--text)' }}>
                  &ldquo;{query.trim()}&rdquo;
                </span>
              </p>
              {query.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onRunQuestion(query.trim());
                    onClose();
                  }}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-[12.5px] font-medium transition-colors hover:brightness-105"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--primary-soft)',
                    color: 'var(--primary-text)',
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ask &ldquo;{query.trim()}&rdquo; in Investigate</span>
                  <CornerDownLeft className="h-3 w-3 opacity-80" aria-hidden="true" />
                </button>
              )}
            </div>
          ) : (
            groupedSections.map(({ group, entries }, sectionIndex) => (
              <div
                key={group}
                role="group"
                aria-label={group}
                className={sectionIndex > 0 ? 'mt-3 pt-2 border-t' : ''}
                style={sectionIndex > 0 ? { borderColor: 'var(--border-subtle)' } : undefined}
              >
                <div
                  className="px-2.5 pb-1.5 pt-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em]"
                  style={{ color: 'var(--text-subtle)' }}
                >
                  {group}
                </div>
                <div className="flex flex-col gap-0.5">
                  {entries.map(({ item, flatIndex }) => {
                    const isSelected = flatIndex === safeActiveIndex;
                    const Icon = item.icon;
                    const accentColor =
                      item.accent === 'secondary' ? 'var(--secondary)' : 'var(--primary)';
                    const accentText =
                      item.accent === 'secondary' ? 'var(--secondary-text)' : 'var(--primary-text)';
                    const accentSoft =
                      item.accent === 'secondary' ? 'var(--secondary-soft)' : 'var(--primary-soft)';

                    return (
                      <div
                        key={item.id}
                        id={`${listboxId}-opt-${item.id}`}
                        data-cmd-id={item.id}
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setActiveIndex(flatIndex)}
                        onClick={item.onSelect}
                        className="group relative flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2.5 transition-colors"
                        style={{
                          backgroundColor: isSelected ? accentSoft : 'transparent',
                        }}
                      >
                        {/* Active left accent bar */}
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-2 bottom-2 w-[2.5px] rounded-full transition-opacity"
                          style={{
                            backgroundColor: accentColor,
                            opacity: isSelected ? 1 : 0,
                          }}
                        />

                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors"
                          style={{
                            borderColor: isSelected ? accentColor : 'var(--border-subtle)',
                            backgroundColor: isSelected ? 'var(--surface-raised)' : 'var(--surface)',
                            color: isSelected ? accentText : 'var(--text-muted)',
                          }}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className="truncate text-[13.5px] font-medium"
                              style={{ color: isSelected ? 'var(--text)' : 'var(--text)' }}
                            >
                              {item.label}
                            </span>
                            {item.isActiveRepo && (
                              <span
                                className="inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[9.5px] font-medium uppercase tracking-wider"
                                style={{
                                  borderColor: 'var(--secondary-border)',
                                  backgroundColor: 'var(--secondary-soft)',
                                  color: 'var(--secondary-text)',
                                }}
                              >
                                <Check className="h-2.5 w-2.5" aria-hidden="true" />
                                active
                              </span>
                            )}
                          </div>
                          {item.description && (
                            <p
                              className="truncate text-[12px]"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {item.description}
                            </p>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {item.hint && !item.isActiveRepo && (
                            <span
                              className="hidden sm:inline-block rounded-md border px-1.5 py-0.5 font-mono text-[10px] tracking-wide"
                              style={{
                                borderColor: 'var(--border-subtle)',
                                backgroundColor: 'var(--surface-raised)',
                                color: isSelected ? 'var(--text-muted)' : 'var(--text-subtle)',
                              }}
                            >
                              {item.hint}
                            </span>
                          )}
                          <CornerDownLeft
                            className="h-3.5 w-3.5 transition-opacity"
                            style={{
                              color: accentColor,
                              opacity: isSelected ? 0.9 : 0,
                            }}
                            aria-hidden="true"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer keyboard legend */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 font-mono text-[10.5px]"
          style={{
            borderColor: 'var(--border)',
            backgroundColor: 'var(--surface-raised)',
            color: 'var(--text-subtle)',
          }}
        >
          <span className="tracking-wide">
            <span style={{ color: 'var(--text-muted)' }}>↑↓</span> Navigate
            <span className="mx-2 opacity-40">·</span>
            <span style={{ color: 'var(--text-muted)' }}>↵</span> Select
            <span className="mx-2 opacity-40">·</span>
            <span style={{ color: 'var(--text-muted)' }}>Esc</span> Close
          </span>
          {selectedRepo && (
            <span
              className="truncate max-w-[220px] uppercase tracking-[0.08em]"
              style={{ color: 'var(--text-muted)' }}
            >
              {selectedRepo.full_name || selectedRepo.name}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
