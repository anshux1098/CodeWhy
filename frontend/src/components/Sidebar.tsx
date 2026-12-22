import React from 'react';
import {
  Compass,
  Terminal,
  Layers,
  GitFork,
  Activity,
  PanelLeftClose,
  PanelLeftOpen,
  FileCode2,
  Cpu,
} from 'lucide-react';

export type AppTab = 'home' | 'workspace' | 'decisions' | 'status' | 'graph' | 'file' | 'mcp';

interface SidebarProps {
  variant?: 'default' | 'landing';
  currentTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  isOpen: boolean;
  onToggle: () => void;
}

interface NavItem {
  id: AppTab;
  label: string;
  icon: React.ElementType;
  accent: string;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Discover',
    items: [
      { id: 'home', label: 'Overview', icon: Compass, accent: 'var(--tab-overview)' },
      { id: 'workspace', label: 'Investigate', icon: Terminal, accent: 'var(--tab-investigate)' },
    ],
  },
  {
    label: 'Analyze',
    items: [
      { id: 'decisions', label: 'Decisions', icon: Layers, accent: 'var(--tab-decisions)' },
      { id: 'file', label: 'Before You Change', icon: FileCode2, accent: 'var(--tab-file)' },
      { id: 'graph', label: 'Knowledge Graph', icon: GitFork, accent: 'var(--tab-graph)' },
    ],
  },
  {
    label: 'System',
    items: [
      { id: 'status', label: 'Repo Status', icon: Activity, accent: 'var(--tab-status)' },
      { id: 'mcp', label: 'MCP Server', icon: Cpu, accent: 'var(--tab-mcp)' },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  isOpen,
  onToggle,
}) => {
  const handleSelect = (id: AppTab) => {
    onSelectTab(id);
    if (isOpen && typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
      onToggle();
    }
  };

  return (
    <>
      {isOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          className="fixed inset-0 z-[35] backdrop-blur-sm lg:hidden"
          style={{ backgroundColor: 'var(--scrim)' }}
          onClick={onToggle}
        />
      )}

      <aside
        className={`cw-sidebar-landing fixed lg:sticky left-0 z-40 lg:z-20 shrink-0 transition-[width,transform] duration-200 ease-in-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0 is-collapsed'
        }`}
      >
        <div className="flex h-full flex-col py-3.5 overflow-y-auto overflow-x-visible">
          {/* Expand / Collapse trigger */}
          <div className={`flex items-center px-3 mb-4 ${isOpen ? 'justify-between' : 'justify-center'}`}>
            {isOpen && <span className="cw-nav-label pl-1.5">Index</span>}
            <button
              type="button"
              onClick={onToggle}
              className="sidebar-toggle cursor-pointer rounded-lg p-1.5"
              title={isOpen ? 'Collapse navigation rail' : 'Expand navigation rail'}
              aria-expanded={isOpen}
              aria-label={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            >
              {isOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
            </button>
          </div>

          <nav aria-label="Main" className="flex flex-col gap-4 px-2.5 flex-1">
            {NAV_GROUPS.map((group, idx) => (
              <div key={group.label} className="flex flex-col gap-1">
                {isOpen ? (
                  <span className="cw-nav-label px-2 pb-1 opacity-80">{group.label}</span>
                ) : idx > 0 ? (
                  <div className="mx-2 mb-1.5 border-t border-[var(--border-subtle)]" aria-hidden="true" />
                ) : null}

                {group.items.map(({ id, label, icon: Icon }) => {
                  const active = currentTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleSelect(id)}
                      aria-label={isOpen ? undefined : label}
                      aria-current={active ? 'page' : undefined}
                      data-nav-tab={id}
                      className={`cw-nav-btn group flex items-center gap-2.5 w-full min-h-[38px] cursor-pointer ${
                        isOpen ? 'px-2 justify-start' : 'px-0 justify-center'
                      }`}
                    >
                      <span className="cw-nav-icon flex items-center justify-center shrink-0">
                        <Icon className="h-[15px] w-[15px]" aria-hidden="true" />
                      </span>
                      {isOpen && (
                        <span className="truncate text-[12.5px] font-medium">{label}</span>
                      )}
                      {!isOpen && (
                        <span className="cw-rail-tooltip hidden lg:inline-flex" aria-hidden="true">
                          {label}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Compact footer stamp */}
          <div
            className={`mt-auto pt-3 border-t border-[var(--border-subtle)] ${
              isOpen ? 'px-4 pb-0.5' : 'px-1 text-center'
            }`}
          >
            {isOpen ? (
              <div className="flex items-center justify-between">
                <p className="cw-version">CODEWHY V1</p>
                <span className="inline-flex items-center gap-1 text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--secondary-soft)] border border-[var(--secondary-border)] text-[var(--secondary-text)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--secondary)]" aria-hidden="true" />
                  local
                </span>
              </div>
            ) : (
              <span className="cw-version text-[8.5px]" title="CodeWhy v1.0">
                v1
              </span>
            )}
          </div>
        </div>
      </aside>
    </>
  );
};
