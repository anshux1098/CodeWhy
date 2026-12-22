import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  Position,
  Handle,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type NodeProps,
  type ReactFlowInstance,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type {
  Repository,
  GraphResponse,
  GraphNode as RawGraphNode,
  Entity,
  QuestionContext,
} from '../types';
import {
  fetchRepositoryGraphResult,
  fetchEntitySearch,
  type GraphFetchResult,
} from '../services/api';
import { DecisionDrawer } from './DecisionDrawer';
import {
  GitFork,
  Layers,
  Search,
  Filter,
  X,
  Clock,
  CheckCircle2,
  XCircle,
  HelpCircle,
  RotateCcw,
  FileCode,
  Folder,
  Key,
  GitCommit,
  GitPullRequest,
  User,
  FileText,
  AlertTriangle,
  Table,
  Workflow,
  Eye,
  EyeOff,
  Database,
  GitBranch,
  Focus,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
  ArrowDownLeft,
  Copy,
  Check,
  Crosshair,
  Quote,
} from 'lucide-react';

const NODE_WIDTH = 296;
const NODE_HEIGHT = 148;
const NODE_SPACING = 408;
const RADIAL_SPACING = 450;

type GraphThemeMode = 'obsidian' | 'paper';

interface GraphPalette {
  mode: GraphThemeMode;
  gridColor: string;
  gridVariant: BackgroundVariant;
  gridGap: number;
  gridSize: number;
  vignette: string;
  labelText: string;
  labelBg: string;
  labelStroke: string;
  nodeSurface: string;
  nodeRaised: string;
  nodeBorderIdle: string;
  nodeShadow: string;
  nodeShadowNeighbor: string;
  nodeShadowSelected: (glow: string, accent: string) => string;
  nodeShadowFocus: string;
  focusBorder: string;
  handleIdle: string;
  handleBorder: string;
  edgeDefault: string;
  nodeColors: {
    active: string;
    superseded: string;
    rejected: string;
    unresolved: string;
    file: string;
    module: string;
    configKey: string;
    commit: string;
    repository: string;
    pullRequest: string;
    evidence: string;
    person: string;
    fallback: string;
  };
  edges: Record<string, { color: string; dashed?: boolean; animated?: boolean }>;
}

const OBSIDIAN_PALETTE: GraphPalette = {
  mode: 'obsidian',
  gridColor: 'rgba(244, 238, 227, 0.14)',
  gridVariant: BackgroundVariant.Dots,
  gridGap: 28,
  gridSize: 1.25,
  vignette:
    'radial-gradient(ellipse 78% 68% at 50% 44%, rgba(224, 159, 90, 0.065) 0%, rgba(58, 209, 197, 0.03) 34%, rgba(7, 8, 11, 0) 68%, rgba(4, 5, 8, 0.42) 100%)',
  labelText: '#F4EEE3',
  labelBg: '#101218',
  labelStroke: 'rgba(244, 238, 227, 0.18)',
  nodeSurface: '#101218',
  nodeRaised: '#161922',
  nodeBorderIdle: 'rgba(244, 238, 227, 0.14)',
  nodeShadow: '0 12px 28px rgba(0, 0, 0, 0.48)',
  nodeShadowNeighbor: '0 14px 30px rgba(0, 0, 0, 0.54)',
  nodeShadowSelected: (glow, accent) => `0 0 0 1px ${accent}, 0 0 28px ${glow}, 0 20px 44px rgba(0, 0, 0, 0.62)`,
  nodeShadowFocus: '0 0 0 1px rgba(244, 238, 227, 0.42), 0 0 32px rgba(224, 159, 90, 0.28), 0 18px 38px rgba(0, 0, 0, 0.58)',
  focusBorder: 'rgba(244, 238, 227, 0.72)',
  handleIdle: '#2A2F3E',
  handleBorder: '#101218',
  edgeDefault: '#ABA496',
  nodeColors: {
    active: '#34D399',
    superseded: '#94A3B8',
    rejected: '#FB7185',
    unresolved: '#FBBF24',
    file: '#3AD1C5',
    module: '#E09F5A',
    configKey: '#D4B483',
    commit: '#E57A67',
    repository: '#F4EEE3',
    pullRequest: '#7EB6CC',
    evidence: '#ABA496',
    person: '#CBB99B',
    fallback: '#E09F5A',
  },
  edges: {
    SUPERSEDES: { color: '#E09F5A', dashed: true, animated: true },
    GOVERNS: { color: '#3AD1C5' },
    DECIDED_IN: { color: '#E57A67' },
    SUPPORTED_BY: { color: '#34D399' },
    AUTHORED: { color: '#7EB6CC' },
    REVIEWED: { color: '#7EB6CC' },
    REFERENCES: { color: '#ABA496' },
  },
};

const PAPER_PALETTE: GraphPalette = {
  mode: 'paper',
  gridColor: 'rgba(21, 22, 25, 0.12)',
  gridVariant: BackgroundVariant.Cross,
  gridGap: 36,
  gridSize: 4,
  vignette:
    'radial-gradient(ellipse 80% 70% at 50% 45%, rgba(200, 70, 48, 0.045) 0%, rgba(26, 110, 105, 0.025) 36%, rgba(244, 239, 230, 0) 68%, rgba(21, 22, 25, 0.045) 100%)',
  labelText: '#151619',
  labelBg: '#FBF8F2',
  labelStroke: 'rgba(21, 22, 25, 0.2)',
  nodeSurface: '#FBF8F2',
  nodeRaised: '#F5F0E6',
  nodeBorderIdle: 'rgba(21, 22, 25, 0.15)',
  nodeShadow: '0 6px 18px rgba(21, 22, 25, 0.08), 0 1px 2px rgba(21, 22, 25, 0.05)',
  nodeShadowNeighbor: '0 10px 24px rgba(21, 22, 25, 0.12)',
  nodeShadowSelected: (glow, accent) => `0 0 0 1px ${accent}, 0 0 22px ${glow}, 0 14px 32px rgba(21, 22, 25, 0.16)`,
  nodeShadowFocus: '0 0 0 1px rgba(21, 22, 25, 0.48), 0 0 24px rgba(200, 70, 48, 0.18), 0 12px 28px rgba(21, 22, 25, 0.14)',
  focusBorder: 'rgba(21, 22, 25, 0.72)',
  handleIdle: '#CFC8BA',
  handleBorder: '#FBF8F2',
  edgeDefault: '#57534B',
  nodeColors: {
    active: '#127A5A',
    superseded: '#5E616B',
    rejected: '#B83227',
    unresolved: '#A8640B',
    file: '#1A6E69',
    module: '#C84630',
    configKey: '#8C5E22',
    commit: '#B54534',
    repository: '#151619',
    pullRequest: '#2C5D7A',
    evidence: '#57534B',
    person: '#6B583E',
    fallback: '#C84630',
  },
  edges: {
    SUPERSEDES: { color: '#C84630', dashed: true, animated: true },
    GOVERNS: { color: '#1A6E69' },
    DECIDED_IN: { color: '#B54534' },
    SUPPORTED_BY: { color: '#127A5A' },
    AUTHORED: { color: '#2C5D7A' },
    REVIEWED: { color: '#2C5D7A' },
    REFERENCES: { color: '#57534B' },
  },
};

function readCurrentTheme(): GraphThemeMode {
  if (typeof document === 'undefined') return 'obsidian';
  return document.documentElement.dataset.theme === 'paper' ? 'paper' : 'obsidian';
}

function useGraphPalette(): GraphPalette {
  const [mode, setMode] = useState<GraphThemeMode>(readCurrentTheme);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const target = document.documentElement;
    const observer = new MutationObserver(() => {
      setMode(readCurrentTheme());
    });
    observer.observe(target, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  return mode === 'paper' ? PAPER_PALETTE : OBSIDIAN_PALETTE;
}

function hexWithAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

type FilterKey =
  | 'Repository'
  | 'CodeEntity'
  | 'Decision'
  | 'PullRequest'
  | 'Evidence'
  | 'Person';

const DEFAULT_FILTERS: Record<FilterKey, boolean> = {
  Repository: true,
  CodeEntity: true,
  Decision: true,
  PullRequest: true,
  Evidence: false, // Hidden by default
  Person: false,   // Hidden by default
};

function getEdgeMeta(edgeType: string, palette: GraphPalette) {
  return (
    palette.edges[edgeType] ?? {
      color: palette.edgeDefault,
    }
  );
}

interface NodeVisualMeta {
  accent: string;
  accentSoft: string;
  accentBorder: string;
  glow: string;
  badgeText: string;
  icon: React.ReactNode;
  isMonoTitle: boolean;
}

function getNodeVisualMeta(
  node: RawGraphNode,
  palette: GraphPalette,
  iconClass = 'w-3.5 h-3.5 shrink-0',
): NodeVisualMeta {
  const isPaper = palette.mode === 'paper';
  const softAlpha = isPaper ? 0.11 : 0.15;
  const borderAlpha = isPaper ? 0.34 : 0.4;
  const glowAlpha = isPaper ? 0.2 : 0.26;
  const c = palette.nodeColors;

  const build = (
    accent: string,
    badgeText: string,
    Icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>,
    isMonoTitle: boolean,
  ): NodeVisualMeta => ({
    accent,
    accentSoft: hexWithAlpha(accent, softAlpha),
    accentBorder: hexWithAlpha(accent, borderAlpha),
    glow: hexWithAlpha(accent, glowAlpha),
    badgeText,
    icon: <Icon className={iconClass} style={{ color: accent }} />,
    isMonoTitle,
  });

  switch (node.type) {
    case 'Decision': {
      const state = String(node.props?.state || 'ACTIVE').toUpperCase();
      if (state === 'SUPERSEDED') return build(c.superseded, 'Superseded', Clock, false);
      if (state === 'REJECTED') return build(c.rejected, 'Rejected', XCircle, false);
      if (state === 'UNRESOLVED') return build(c.unresolved, 'Unresolved', HelpCircle, false);
      return build(c.active, 'Active', CheckCircle2, false);
    }
    case 'CodeEntity': {
      const entType = String(node.props?.entity_type || 'File');
      if (entType === 'Module') return build(c.module, 'Module', Folder, true);
      if (entType === 'ConfigKey') return build(c.configKey, 'ConfigKey', Key, true);
      return build(c.file, 'File', FileCode, true);
    }
    case 'Commit':
      return build(c.commit, 'Commit', GitCommit, true);
    case 'Repository':
      return build(c.repository, 'Repository', GitBranch, true);
    case 'PullRequest':
      return build(
        c.pullRequest,
        node.props?.merged === false ? 'PR (Open)' : 'PR',
        GitPullRequest,
        false,
      );
    case 'Evidence':
      return build(c.evidence, 'Evidence', FileText, false);
    case 'Person':
      return build(c.person, 'Person', User, false);
    default:
      return build(c.fallback, node.type, Workflow, false);
  }
}

function decisionStateBadgeClass(state: string) {
  const upper = state.toUpperCase();
  if (upper === 'ACTIVE') return 'status-badge-active';
  if (upper === 'SUPERSEDED') return 'status-badge-superseded';
  if (upper === 'REJECTED') return 'status-badge-rejected';
  return 'status-badge-unresolved';
}

function shortNodeId(id: string) {
  return id.replace(/^(dec_|file:|key:|module:|person:|pr:|ev:|commit:)/, '');
}

function radialNodePositions(
  nodes: RawGraphNode[],
  edges: GraphResponse['edges'],
  focusId?: string | null,
): Map<string, { x: number; y: number }> {
  const adjacency = new Map(nodes.map((node) => [node.id, new Set<string>()]));
  for (const edge of edges) {
    adjacency.get(edge.source)?.add(edge.target);
    adjacency.get(edge.target)?.add(edge.source);
  }

  const degree = (id: string) => adjacency.get(id)?.size ?? 0;
  const rootNode =
    nodes.find((node) => node.id === focusId) ??
    [...nodes].sort((a, b) => degree(b.id) - degree(a.id) || a.id.localeCompare(b.id))[0];
  if (!rootNode) return new Map();
  const rootId = rootNode.id;
  const levels = new Map<string, number>([[rootId, 0]]);
  const queue = [rootId];

  for (let index = 0; index < queue.length; index += 1) {
    const nodeId = queue[index];
    for (const neighbor of adjacency.get(nodeId) ?? []) {
      if (levels.has(neighbor)) continue;
      levels.set(neighbor, (levels.get(nodeId) ?? 0) + 1);
      queue.push(neighbor);
    }
  }

  const maxLevel = Math.max(0, ...levels.values());
  for (const node of nodes) {
    if (!levels.has(node.id)) levels.set(node.id, maxLevel + 1);
  }

  const rings = new Map<number, RawGraphNode[]>();
  for (const node of nodes) {
    const level = levels.get(node.id) ?? 0;
    const ring = rings.get(level) ?? [];
    ring.push(node);
    rings.set(level, ring);
  }

  const positions = new Map<string, { x: number; y: number }>([
    [rootId, { x: -NODE_WIDTH / 2, y: -NODE_HEIGHT / 2 }],
  ]);
  for (const [level, ring] of rings) {
    if (level === 0) continue;
    ring.sort((a, b) => degree(b.id) - degree(a.id) || a.id.localeCompare(b.id));
    const radius = Math.max(RADIAL_SPACING * level, (ring.length * NODE_SPACING) / (2 * Math.PI));
    const offset = ((level % 2) * Math.PI) / Math.max(ring.length, 1);
    ring.forEach((node, index) => {
      const angle = (2 * Math.PI * index) / ring.length + offset;
      positions.set(node.id, {
        x: Math.cos(angle) * radius - NODE_WIDTH / 2,
        y: Math.sin(angle) * radius - NODE_HEIGHT / 2,
      });
    });
  }
  return positions;
}

const GraphPaletteContext = React.createContext<GraphPalette>(OBSIDIAN_PALETTE);

// Custom Node Data
interface CustomNodeData extends Record<string, unknown> {
  raw: RawGraphNode;
  isSelected: boolean;
  isNeighbor: boolean;
  isDimmed: boolean;
  isFocus: boolean;
  degree: number;
  onSelect: (node: RawGraphNode) => void;
  onHover: (nodeId: string | null) => void;
  onOpenDecision?: (decisionId: string) => void;
}

// Architectural Specimen Plate Node Component
const CodeWhyGraphNode: React.FC<NodeProps<Node<CustomNodeData>>> = ({ data, selected }) => {
  const node = data.raw;
  const palette = React.useContext(GraphPaletteContext);
  const isSelected = selected || data.isSelected;
  const meta = getNodeVisualMeta(node, palette);

  const borderColor = isSelected
    ? meta.accent
    : data.isFocus
      ? palette.focusBorder
      : data.isNeighbor
        ? meta.accentBorder
        : palette.nodeBorderIdle;

  const boxShadow = isSelected
    ? palette.nodeShadowSelected(meta.glow, meta.accent)
    : data.isFocus
      ? palette.nodeShadowFocus
      : data.isNeighbor
        ? `${palette.nodeShadowNeighbor}, 0 0 18px ${meta.accentSoft}`
        : palette.nodeShadow;

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        data.onSelect(node);
      }}
      onMouseEnter={() => data.onHover(node.id)}
      onMouseLeave={() => data.onHover(null)}
      style={{
        borderColor,
        boxShadow,
        background: isSelected
          ? `linear-gradient(180deg, ${meta.accentSoft} 0%, var(--surface-raised) 52%, var(--surface-card) 100%)`
          : 'linear-gradient(180deg, var(--surface-raised) 0%, var(--surface-card) 100%)',
      }}
      className={`relative w-[296px] min-h-[144px] px-4 pt-3.5 pb-3 rounded-xl border overflow-hidden cursor-pointer select-none group text-left transition-all duration-200 ${
        data.isDimmed ? 'opacity-25 scale-[0.985]' : 'opacity-100'
      }`}
    >
      {/* Top semantic hairline rule */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
        style={{
          background:
            isSelected || data.isFocus || data.isNeighbor
              ? `linear-gradient(90deg, transparent 0%, ${meta.accent} 20%, ${meta.accent} 80%, transparent 100%)`
              : `linear-gradient(90deg, ${meta.accent} 0%, transparent 88%)`,
          opacity: isSelected || data.isFocus ? 1 : 0.72,
        }}
      />

      {/* Subtle corner drafting ticks on focus specimen */}
      {data.isFocus && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1.5 right-1.5 w-2 h-2 border-t border-r"
            style={{ borderColor: meta.accent }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1.5 left-1.5 w-2 h-2 border-b border-l"
            style={{ borderColor: meta.accent }}
          />
        </>
      )}

      <Handle
        type="target"
        position={Position.Left}
        className="!w-2.5 !h-2.5 !border-2 transition-transform group-hover:scale-125"
        style={{
          backgroundColor: isSelected || data.isNeighbor ? meta.accent : 'var(--border-strong)',
          borderColor: 'var(--surface-card)',
        }}
      />

      <div className="flex items-center justify-between gap-2 mb-2">
        <span
          className="text-[10px] font-mono px-2 py-0.5 rounded-md border font-semibold inline-flex items-center gap-1.5 tracking-tight"
          style={{
            backgroundColor: meta.accentSoft,
            borderColor: meta.accentBorder,
            color: 'var(--text)',
          }}
        >
          {meta.icon}
          <span>{meta.badgeText}</span>
        </span>

        <div className="flex items-center gap-1.5 min-w-0">
          {data.isFocus ? (
            <span
              className="text-[9px] font-mono font-bold uppercase tracking-wider rounded-md px-1.5 py-0.5 border"
              style={{
                backgroundColor: 'var(--primary)',
                borderColor: 'var(--primary)',
                color: 'var(--accent-contrast)',
              }}
            >
              Focus
            </span>
          ) : (
            <span
              className="text-[10px] font-mono text-[var(--text-subtle)] truncate max-w-[104px]"
              title={node.id}
            >
              {shortNodeId(node.id)}
            </span>
          )}
        </div>
      </div>

      <div
        className={`leading-snug break-words line-clamp-3 transition-colors text-[var(--text)] ${
          meta.isMonoTitle
            ? 'text-[13px] font-mono font-semibold'
            : 'text-[13.5px] font-display font-semibold tracking-[-0.012em]'
        }`}
        title={node.label}
      >
        {node.label}
      </div>

      {node.props?.path && (
        <div
          className="text-[11px] font-mono text-[var(--text-muted)] break-all line-clamp-1 mt-1.5 opacity-85"
          title={String(node.props.path)}
        >
          {String(node.props.path)}
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-2 min-h-[18px]">
        {node.props?.rule ? (
          <span
            className="text-[10px] font-mono px-1.5 py-0.5 rounded border truncate max-w-[195px]"
            style={{
              backgroundColor: 'var(--surface-lowest)',
              color: 'var(--primary-text)',
              borderColor: 'var(--border-strong)',
            }}
          >
            Rule: {String(node.props.rule)}
          </span>
        ) : node.props?.number !== undefined ? (
          <span className="text-[10px] font-mono text-[var(--text-subtle)]">
            #{String(node.props.number)}
          </span>
        ) : (
          <span />
        )}

        {data.degree > 0 && (
          <span className="text-[10px] font-mono text-[var(--text-subtle)] tabular-nums shrink-0">
            {data.degree} {data.degree === 1 ? 'link' : 'links'}
          </span>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!w-2.5 !h-2.5 !border-2 transition-transform group-hover:scale-125"
        style={{
          backgroundColor: isSelected || data.isNeighbor ? meta.accent : 'var(--border-strong)',
          borderColor: 'var(--surface-card)',
        }}
      />
    </div>
  );
};

const nodeTypes = {
  customNode: CodeWhyGraphNode,
};

interface GraphExplorerViewProps {
  selectedRepo: Repository | null;
  questionContext: QuestionContext | null;
  onAskQuestion: () => void;
}

const GraphSkeleton: React.FC<{ focusEntityId: string | null }> = ({ focusEntityId }) => (
  <div className="flex-1 relative flex items-center justify-center overflow-hidden p-6">
    {/* Architectural concentric drafting rings */}
    <div
      aria-hidden="true"
      className="pointer-events-none absolute w-[540px] h-[540px] rounded-full border"
      style={{ borderColor: 'var(--border)' }}
    />
    <div
      aria-hidden="true"
      className="pointer-events-none absolute w-[860px] h-[860px] rounded-full border border-dashed"
      style={{ borderColor: 'var(--border-subtle)' }}
    />

    {/* Ghost specimen plates */}
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-55">
      <div className="relative w-[760px] h-[420px] hidden sm:block">
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[260px] h-[126px] rounded-xl border border-[var(--border-strong)] bg-[var(--surface)]/90 animate-pulse p-4 space-y-3">
          <div className="h-4 w-20 rounded bg-[var(--surface-hover)]" />
          <div className="h-4 w-44 rounded bg-[var(--surface-raised)]" />
          <div className="h-3 w-32 rounded bg-[var(--surface-hover)]/70" />
        </div>
        <div className="absolute left-4 top-6 w-[210px] h-[106px] rounded-xl border border-[var(--border)] bg-[var(--surface)]/75 animate-pulse p-3.5 space-y-2.5">
          <div className="h-3.5 w-16 rounded bg-[var(--surface-hover)]" />
          <div className="h-3.5 w-36 rounded bg-[var(--surface-raised)]" />
        </div>
        <div className="absolute right-4 top-10 w-[210px] h-[106px] rounded-xl border border-[var(--border)] bg-[var(--surface)]/75 animate-pulse p-3.5 space-y-2.5">
          <div className="h-3.5 w-20 rounded bg-[var(--surface-hover)]" />
          <div className="h-3.5 w-32 rounded bg-[var(--surface-raised)]" />
        </div>
        <div className="absolute left-16 bottom-6 w-[210px] h-[106px] rounded-xl border border-[var(--border)] bg-[var(--surface)]/75 animate-pulse p-3.5 space-y-2.5">
          <div className="h-3.5 w-14 rounded bg-[var(--surface-hover)]" />
          <div className="h-3.5 w-36 rounded bg-[var(--surface-raised)]" />
        </div>
        <div className="absolute right-12 bottom-4 w-[210px] h-[106px] rounded-xl border border-[var(--border)] bg-[var(--surface)]/75 animate-pulse p-3.5 space-y-2.5">
          <div className="h-3.5 w-16 rounded bg-[var(--surface-hover)]" />
          <div className="h-3.5 w-28 rounded bg-[var(--surface-raised)]" />
        </div>
      </div>
    </div>

    <div
      className="relative z-10 inline-flex items-center gap-3 px-4 py-2.5 rounded-full border border-[var(--border-strong)] backdrop-blur-xl shadow-lg"
      style={{ backgroundColor: 'var(--surface-glass)' }}
    >
      <span className="w-2.5 h-2.5 rounded-full bg-[var(--primary)] animate-ping" />
      <p className="text-xs font-mono text-[var(--text)] tracking-tight">
        Loading {focusEntityId ? 'focused subgraph' : 'repository graph'}...
      </p>
    </div>
  </div>
);

export const GraphExplorerView: React.FC<GraphExplorerViewProps> = ({
  selectedRepo,
  questionContext,
}) => {
  const palette = useGraphPalette();

  const [graphData, setGraphData] = useState<GraphResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isGraphOffline, setIsGraphOffline] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Focused entity for a bounded subgraph; null shows the whole repository graph.
  const [focusEntityId, setFocusEntityId] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  // Search input for entities
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<Entity[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // View mode: Visual Graph vs Accessible List View
  const [viewMode, setViewMode] = useState<'graph' | 'list'>('graph');

  // Selected & hovered node for inspector + neighborhood dimming
  const [selectedNode, setSelectedNode] = useState<RawGraphNode | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [activeDecisionDrawerId, setActiveDecisionDrawerId] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<{ nodeId: string; status: 'copied' | 'failed' } | null>(null);
  const copyStatus = copyState && copyState.nodeId === selectedNode?.id ? copyState.status : 'idle';

  // Collapsible legend for maximum graph viewport
  const [isLegendOpen, setIsLegendOpen] = useState(true);
  const rfInstanceRef = useRef<ReactFlowInstance<Node<CustomNodeData>, Edge> | null>(null);
  const searchSeqRef = useRef(0);
  const pendingCenterNodeIdRef = useRef<string | null>(null);
  const lastFitKeyRef = useRef<string>('');

  // Filters (Evidence and Person hidden by default as specified)
  const [filters, setFilters] = useState<Record<FilterKey, boolean>>(DEFAULT_FILTERS);

  // Simulated test states toggle (dev-only)
  const [simulateOffline, setSimulateOffline] = useState(false);
  const [simulateTruncated, setSimulateTruncated] = useState(false);

  // Resolve active repo ID
  const urlMatch = typeof window !== 'undefined'
    ? window.location.pathname.match(/\/r\/([^/]+)/)
    : null;
  const repoId = selectedRepo?.id || (urlMatch ? decodeURIComponent(urlMatch[1]) : '');
  const activeQuestion = questionContext?.repositoryId === repoId ? questionContext : null;
  const questionEntityId = activeQuestion?.response.entity?.id ?? null;

  // Render-time adjustment avoids cascading setState inside an effect.
  const contextResetKey = `${repoId}::${questionEntityId ?? ''}`;
  const [prevContextResetKey, setPrevContextResetKey] = useState(contextResetKey);
  if (prevContextResetKey !== contextResetKey) {
    setPrevContextResetKey(contextResetKey);
    setFocusEntityId(questionEntityId);
    setSelectedNode(null);
    setHoveredNodeId(null);
  }

  // Close search dropdown on outside click
  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as globalThis.Node)
      ) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  // Keyboard shortcuts: '/' focuses search; 'Escape' closes search dropdown or node inspector
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (event.key === '/' && !isTyping && !activeDecisionDrawerId) {
        event.preventDefault();
        searchInputRef.current?.focus();
        setIsSearchOpen(true);
      } else if (event.key === 'Escape' && !activeDecisionDrawerId) {
        if (isSearchOpen) {
          setIsSearchOpen(false);
          searchInputRef.current?.blur();
        } else if (selectedNode) {
          setSelectedNode(null);
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [activeDecisionDrawerId, isSearchOpen, selectedNode]);

  // Fetch graph data
  useEffect(() => {
    if (!repoId) return;
    let cancelled = false;
    const run = async () => {
      if (simulateOffline) {
        if (!cancelled) {
          setIsGraphOffline(true);
          setIsLoading(false);
        }
        return;
      }
      if (!cancelled) {
        setIsLoading(true);
        setErrorMessage(null);
      }
      const result: GraphFetchResult = await fetchRepositoryGraphResult(
        repoId,
        focusEntityId || undefined,
      );
      if (cancelled) return;
      if (result.status === 'offline') {
        setIsGraphOffline(true);
        setGraphData(null);
      } else if (result.status === 'not_found') {
        setIsGraphOffline(false);
        setErrorMessage('Repository or entity not found in graph');
        setGraphData(null);
      } else if (result.status === 'error') {
        setIsGraphOffline(false);
        setErrorMessage(result.message);
        setGraphData(null);
      } else {
        setIsGraphOffline(false);
        setGraphData(simulateTruncated ? { ...result.data, truncated: true } : result.data);
      }
      setIsLoading(false);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [repoId, focusEntityId, reloadToken, simulateOffline, simulateTruncated]);

  // Debounced search for entities via GET /api/v1/repositories/{id}/entities?q=...
  useEffect(() => {
    const seq = searchSeqRef.current + 1;
    searchSeqRef.current = seq;

    if (!searchQuery.trim() || !repoId) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      const res = await fetchEntitySearch(repoId, searchQuery.trim());
      if (!cancelled && seq === searchSeqRef.current) {
        if (res && res.entities) {
          setSearchResults(res.entities);
        } else {
          setSearchResults([]);
        }
        setIsSearching(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, repoId]);

  const effectiveGraphData = repoId ? graphData : null;
  const effectiveIsLoading = repoId ? isLoading : false;
  const effectiveIsGraphOffline = repoId ? isGraphOffline : false;
  const effectiveErrorMessage = repoId ? errorMessage : null;

  // Live node counts by filter type from API response
  const typeCounts = useMemo(() => {
    const counts: Record<FilterKey, number> = {
      Repository: 0,
      CodeEntity: 0,
      Decision: 0,
      PullRequest: 0,
      Evidence: 0,
      Person: 0,
    };
    if (!effectiveGraphData?.nodes) return counts;
    for (const node of effectiveGraphData.nodes) {
      const key = node.type as FilterKey;
      if (key in counts) counts[key] += 1;
    }
    return counts;
  }, [effectiveGraphData]);

  // Map raw nodes by ID for quick neighbor lookups
  const nodesById = useMemo(() => {
    const map = new Map<string, RawGraphNode>();
    if (!effectiveGraphData?.nodes) return map;
    for (const node of effectiveGraphData.nodes) {
      map.set(node.id, node);
    }
    return map;
  }, [effectiveGraphData]);

  // Filter nodes based on node-type toggles
  const visibleNodesList = useMemo(() => {
    if (!effectiveGraphData?.nodes) return [];
    return effectiveGraphData.nodes.filter((node) => {
      const typeKey = node.type as FilterKey;
      if (filters[typeKey] !== undefined && !filters[typeKey]) {
        return false;
      }
      return true;
    });
  }, [effectiveGraphData, filters]);

  const visibleNodeIds = useMemo(() => {
    return new Set(visibleNodesList.map((n) => n.id));
  }, [visibleNodesList]);

  // Filter edges: only connect between currently visible nodes
  const visibleEdgesList = useMemo(() => {
    if (!effectiveGraphData?.edges) return [];
    return effectiveGraphData.edges.filter(
      (edge) => visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target),
    );
  }, [effectiveGraphData, visibleNodeIds]);

  // Precompute inbound/outbound counts from effectiveGraphData
  const nodeDegrees = useMemo(() => {
    const counts = new Map<string, { inCount: number; outCount: number }>();
    if (!effectiveGraphData?.edges) return counts;
    for (const edge of effectiveGraphData.edges) {
      const src = counts.get(edge.source) ?? { inCount: 0, outCount: 0 };
      src.outCount += 1;
      counts.set(edge.source, src);
      const tgt = counts.get(edge.target) ?? { inCount: 0, outCount: 0 };
      tgt.inCount += 1;
      counts.set(edge.target, tgt);
    }
    return counts;
  }, [effectiveGraphData]);

  // Stable callbacks passed into React Flow custom nodes
  const handleSelectNode = useCallback((node: RawGraphNode) => {
    setSelectedNode(node);
  }, []);

  const handleHoverNode = useCallback((nodeId: string | null) => {
    setHoveredNodeId(nodeId);
  }, []);

  const handleOpenDecision = useCallback((decId: string) => {
    setActiveDecisionDrawerId(decId);
  }, []);

  // Build graph structure & radial positions ONLY when data, filters, or focus change.
  // Theme/selection/hover update visuals in place so dragged positions never snap back.
  const { structuralNodes, structuralEdges } = useMemo(() => {
    if (visibleNodesList.length === 0) {
      return { structuralNodes: [], structuralEdges: [] };
    }

    const sortedNodes = [...visibleNodesList].sort((a, b) => a.id.localeCompare(b.id));
    const sortedEdges = [...visibleEdgesList].sort((a, b) =>
      `${a.source}->${a.target}:${a.type}`.localeCompare(`${b.source}->${b.target}:${b.type}`),
    );
    const positions = radialNodePositions(sortedNodes, sortedEdges, focusEntityId);

    const rfNodes: Node<CustomNodeData>[] = sortedNodes.map((node) => {
      const deg = nodeDegrees.get(node.id);
      return {
        id: node.id,
        type: 'customNode',
        position: positions.get(node.id) ?? { x: 0, y: 0 },
        data: {
          raw: node,
          isSelected: false,
          isNeighbor: false,
          isDimmed: false,
          isFocus: node.id === focusEntityId,
          degree: (deg?.inCount ?? 0) + (deg?.outCount ?? 0),
          onSelect: handleSelectNode,
          onHover: handleHoverNode,
          onOpenDecision: handleOpenDecision,
        },
      };
    });

    const rfEdges: Edge[] = sortedEdges.map((edge, idx) => {
      const edgeLabel = edge.rule ? `${edge.type} (${edge.rule})` : edge.type;

      return {
        id: `e-${edge.source}-${edge.target}-${idx}`,
        source: edge.source,
        target: edge.target,
        type: 'default',
        animated: edge.type === 'SUPERSEDES',
        label: edgeLabel,
        labelBgPadding: [7, 3],
        labelBgBorderRadius: 6,
        data: {
          edgeType: edge.type,
        },
      };
    });

    return { structuralNodes: rfNodes, structuralEdges: rfEdges };
  }, [
    visibleNodesList,
    visibleEdgesList,
    focusEntityId,
    nodeDegrees,
    handleSelectNode,
    handleHoverNode,
    handleOpenDecision,
  ]);

  const [nodes, setNodes, onNodesChange] = useNodesState<Node<CustomNodeData>>(structuralNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(structuralEdges);

  // Sync structural layout updates
  useEffect(() => {
    setNodes(structuralNodes);
    setEdges(structuralEdges);
  }, [structuralNodes, structuralEdges, setNodes, setEdges]);

  // Compute active highlight neighborhood (selected takes precedence over hover)
  const activeHighlightId = selectedNode?.id ?? hoveredNodeId;
  const activeNeighbors = useMemo(() => {
    if (!activeHighlightId) return null;
    const neighborSet = new Set<string>([activeHighlightId]);
    for (const edge of visibleEdgesList) {
      if (edge.source === activeHighlightId) neighborSet.add(edge.target);
      if (edge.target === activeHighlightId) neighborSet.add(edge.source);
    }
    return neighborSet;
  }, [activeHighlightId, visibleEdgesList]);

  // Apply theme palette + neighborhood dimming in place (preserving dragged positions!)
  useEffect(() => {
    setNodes((prev) =>
      prev.map((node) => {
        const isSelected = selectedNode?.id === node.id;
        const isNeighbor = Boolean(
          activeNeighbors && activeNeighbors.has(node.id) && node.id !== activeHighlightId,
        );
        const isDimmed = Boolean(activeNeighbors && !activeNeighbors.has(node.id));
        if (
          node.data.isSelected === isSelected &&
          node.data.isNeighbor === isNeighbor &&
          node.data.isDimmed === isDimmed
        ) {
          return node;
        }
        return {
          ...node,
          zIndex: isSelected ? 20 : isNeighbor ? 10 : 1,
          data: {
            ...node.data,
            isSelected,
            isNeighbor,
            isDimmed,
          },
        };
      }),
    );

    setEdges((prev) =>
      prev.map((edge) => {
        const isIncident = Boolean(
          activeHighlightId &&
            (edge.source === activeHighlightId || edge.target === activeHighlightId),
        );
        const isDimmed = Boolean(activeHighlightId && !isIncident);
        const edgeType = String(edge.data?.edgeType || '');
        const meta = getEdgeMeta(edgeType, palette);
        const isDashed = Boolean(meta.dashed);
        const nextOpacity = isDimmed ? 0.14 : isIncident ? 1 : palette.mode === 'paper' ? 0.85 : 0.78;
        const nextWidth = isIncident ? 2.5 : isDashed ? 2.0 : 1.7;
        const nextLabelOpacity = isDimmed ? 0.18 : 1;

        return {
          ...edge,
          zIndex: isIncident ? 15 : 0,
          animated: Boolean(meta.animated),
          style: {
            stroke: meta.color,
            strokeWidth: nextWidth,
            strokeDasharray: isDashed ? '6,5' : undefined,
            opacity: nextOpacity,
            transition: 'opacity 180ms ease, stroke-width 180ms ease, stroke 180ms ease',
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 14,
            height: 14,
            color: meta.color,
          },
          labelStyle: {
            fill: palette.labelText,
            fontSize: 10,
            fontFamily: 'var(--font-mono)',
            fontWeight: 600,
            letterSpacing: '0.01em',
            opacity: nextLabelOpacity,
          },
          labelBgStyle: {
            fill: palette.labelBg,
            fillOpacity: isDimmed ? 0.25 : 0.96,
            stroke: palette.labelStroke,
            strokeWidth: 1,
            strokeOpacity: isDimmed ? 0.12 : isIncident ? 0.6 : 1,
          },
        };
      }),
    );
  }, [activeHighlightId, activeNeighbors, selectedNode?.id, palette, structuralEdges, setNodes, setEdges]);

  const centerOnNode = useCallback((nodeId: string) => {
    const instance = rfInstanceRef.current;
    if (!instance) return false;
    const rfNode = instance.getNode(nodeId);
    if (!rfNode) return false;
    const cx = rfNode.position.x + (rfNode.measured?.width ?? NODE_WIDTH) / 2;
    const cy = rfNode.position.y + (rfNode.measured?.height ?? NODE_HEIGHT) / 2;
    instance.setCenter(cx, cy, { zoom: Math.max(instance.getZoom(), 0.92), duration: 360 });
    return true;
  }, []);

  // Complete a queued jump-to-neighbor center once a newly revealed node mounts
  useEffect(() => {
    const pendingId = pendingCenterNodeIdRef.current;
    if (!pendingId || viewMode !== 'graph') return;
    if (visibleNodeIds.has(pendingId)) {
      const raf = requestAnimationFrame(() => {
        if (centerOnNode(pendingId)) {
          pendingCenterNodeIdRef.current = null;
        }
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [visibleNodeIds, nodes, viewMode, centerOnNode]);

  const handleJumpToNode = useCallback(
    (nodeId: string) => {
      const targetNode = nodesById.get(nodeId);
      if (!targetNode) return;
      const typeKey = targetNode.type as FilterKey;
      if (typeKey in filters && !filters[typeKey]) {
        setFilters((prev) => ({ ...prev, [typeKey]: true }));
        pendingCenterNodeIdRef.current = nodeId;
      } else if (viewMode === 'graph') {
        if (!centerOnNode(nodeId)) {
          pendingCenterNodeIdRef.current = nodeId;
        }
      }
      setSelectedNode(targetNode);
    },
    [nodesById, filters, viewMode, centerOnNode],
  );

  // Toggle filter
  const toggleFilter = (key: FilterKey) => {
    setFilters((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Connected edges for the selected node detail panel
  const connectedDetails = useMemo(() => {
    if (!selectedNode || !effectiveGraphData?.edges) return { inbound: [], outbound: [] };
    const inbound = effectiveGraphData.edges.filter((e) => e.target === selectedNode.id);
    const outbound = effectiveGraphData.edges.filter((e) => e.source === selectedNode.id);
    return { inbound, outbound };
  }, [selectedNode, effectiveGraphData]);

  // Fit the graph explorer flush inside the remaining viewport below navbar + any active banners
  // so the bottom Legend bar and React Flow zoom controls always sit above y=innerHeight on initial load.
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof window === 'undefined') return;

    const updateHeight = () => {
      const elPageTop = Math.max(0, el.getBoundingClientRect().top + window.scrollY);
      const nextHeight = Math.max(480, Math.floor(window.innerHeight - elPageTop));
      el.style.height = `${nextHeight}px`;
      el.style.maxHeight = `${nextHeight}px`;
    };

    updateHeight();
    const raf = requestAnimationFrame(updateHeight);
    const timer = window.setTimeout(updateHeight, 120);
    window.addEventListener('resize', updateHeight);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => updateHeight())
        : null;
    resizeObserver?.observe(document.body);
    if (el.parentElement) resizeObserver?.observe(el.parentElement);

    const appShell = el.parentElement?.parentElement;
    const mutationObserver =
      typeof MutationObserver !== 'undefined' && appShell
        ? new MutationObserver(() => updateHeight())
        : null;
    mutationObserver?.observe(appShell as Element, { childList: true, subtree: false });

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('resize', updateHeight);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
    };
  }, [activeQuestion]);

  // Refit once React Flow finishes measuring nodes when the graph dataset/focus/view changes
  const fitKey = `${repoId}::${focusEntityId ?? ''}::${visibleNodesList.length}::${viewMode}`;
  useEffect(() => {
    if (viewMode !== 'graph' || visibleNodesList.length === 0) return;
    if (lastFitKeyRef.current === fitKey) return;
    let raf = 0;
    const timer = window.setTimeout(() => {
      raf = requestAnimationFrame(() => {
        if (!rfInstanceRef.current) return;
        rfInstanceRef.current.fitView({
          padding: 0.22,
          minZoom: 0.45,
          maxZoom: 1.0,
          duration: 200,
        });
        lastFitKeyRef.current = fitKey;
      });
    }, 120);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [fitKey, viewMode, visibleNodesList.length]);

  const handleFitView = useCallback(() => {
    rfInstanceRef.current?.fitView({ padding: 0.22, minZoom: 0.45, maxZoom: 1.1, duration: 280 });
  }, []);

  const handleCopyNodeId = useCallback(async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopyState({ nodeId: id, status: 'copied' });
      setTimeout(() => {
        setCopyState((prev) => (prev?.nodeId === id ? null : prev));
      }, 1800);
    } catch {
      setCopyState({ nodeId: id, status: 'failed' });
      setTimeout(() => {
        setCopyState((prev) => (prev?.nodeId === id ? null : prev));
      }, 2000);
    }
  }, []);

  const c = palette.nodeColors;
  const filterChips: Array<{
    key: FilterKey;
    label: string;
    activeDot: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'Repository',
      label: 'Repository',
      activeDot: c.repository,
      icon: <GitBranch className="w-3 h-3 shrink-0" />,
    },
    {
      key: 'CodeEntity',
      label: 'Entities (File/Module/Key)',
      activeDot: c.file,
      icon: <FileCode className="w-3 h-3 shrink-0" />,
    },
    {
      key: 'Decision',
      label: 'Decisions',
      activeDot: c.active,
      icon: <CheckCircle2 className="w-3 h-3 shrink-0" />,
    },
    {
      key: 'PullRequest',
      label: 'Pull Requests',
      activeDot: c.pullRequest,
      icon: <GitPullRequest className="w-3 h-3 shrink-0" />,
    },
    {
      key: 'Evidence',
      label: `Evidence ${filters.Evidence ? '(Shown)' : '(Hidden)'}`,
      activeDot: c.evidence,
      icon: filters.Evidence ? <Eye className="w-3 h-3 shrink-0" /> : <EyeOff className="w-3 h-3 shrink-0" />,
    },
    {
      key: 'Person',
      label: `People ${filters.Person ? '(Shown)' : '(Hidden)'}`,
      activeDot: c.person,
      icon: filters.Person ? <Eye className="w-3 h-3 shrink-0" /> : <EyeOff className="w-3 h-3 shrink-0" />,
    },
  ];

  const selectedMeta = selectedNode
    ? getNodeVisualMeta(selectedNode, palette, 'w-3.5 h-3.5 shrink-0')
    : null;
  const selectedPropsEntries = selectedNode ? Object.entries(selectedNode.props || {}) : [];

  return (
    <div
      ref={rootRef}
      className="flex flex-col h-[calc(100vh-var(--cw-header-h,62px))] min-h-[480px] w-full text-[var(--text)] overflow-hidden select-none"
      style={{ backgroundColor: 'transparent' }}
    >
      {/* Translucent Architectural Header & Controls Bar */}
      <header
        className="border-b border-[var(--border)] backdrop-blur-xl px-3.5 sm:px-5 py-1.5 shrink-0 z-20"
        style={{ backgroundColor: 'var(--surface-glass)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Title & Live Node/Edge Telemetry */}
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--primary-soft)',
                borderColor: 'var(--border-strong)',
                color: 'var(--primary-text)',
              }}
            >
              <GitFork className="w-4 h-4" />
            </div>

            <div className="min-w-0">
              {focusEntityId && (
                <div className="flex items-center gap-1.5 text-[10px] font-mono mb-0.5">
                  <span className="text-[var(--text-subtle)] uppercase tracking-wider">focus:</span>
                  <code className="text-[var(--text)] bg-[var(--surface-lowest)] px-1.5 py-0.5 rounded border border-[var(--border)] max-w-[240px] truncate">
                    {focusEntityId}
                  </code>
                </div>
              )}
              <h1 className="text-[15px] font-semibold font-display text-[var(--text)] tracking-[-0.02em] flex flex-wrap items-center gap-2">
                <span>Connected Knowledge Graph</span>
                {effectiveIsLoading ? (
                  <span
                    className="text-[10px] font-mono px-2 py-0.5 rounded-full border animate-pulse"
                    style={{
                      backgroundColor: 'var(--primary-soft)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--primary-text)',
                    }}
                  >
                    Loading graph...
                  </span>
                ) : effectiveGraphData ? (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-[var(--surface-lowest)] border border-[var(--border)] text-[var(--text-muted)] tabular-nums">
                    <span>
                      {visibleNodesList.length} of {effectiveGraphData.nodes.length} nodes
                    </span>
                    <span className="text-[var(--text-subtle)]">·</span>
                    <span>{visibleEdgesList.length} edges</span>
                  </span>
                ) : null}
              </h1>
            </div>
          </div>

          {/* Center: Command Search Entities autocomplete */}
          <div ref={searchContainerRef} className="relative w-full sm:w-72 lg:w-[356px] xl:w-[380px]">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--primary)' }}
              />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  const next = e.target.value;
                  setSearchQuery(next);
                  if (!next.trim()) {
                    setSearchResults([]);
                    setIsSearching(false);
                  }
                  setIsSearchOpen(true);
                }}
                onFocus={() => setIsSearchOpen(true)}
                placeholder="Search entities (e.g. retry, config)..."
                className="dev-input w-full pl-9 pr-9 py-1.5 min-h-[34px] rounded-xl text-[11.5px] font-mono"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults([]);
                    setIsSearchOpen(false);
                  }}
                  aria-label="Clear entity search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-[var(--text-subtle)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--surface)] text-[10px] font-mono text-[var(--text-subtle)] leading-none">
                  /
                </kbd>
              )}
            </div>

            {/* Dropdown search results */}
            {isSearchOpen && (searchResults.length > 0 || isSearching) && (
              <div
                className="absolute top-full left-0 right-0 mt-1.5 border border-[var(--border-strong)] rounded-xl shadow-2xl overflow-hidden z-50 text-xs font-mono max-h-72 overflow-y-auto backdrop-blur-xl"
                style={{ backgroundColor: 'var(--surface-raised)' }}
              >
                <div className="px-3 py-2 border-b border-[var(--border)] text-[10px] text-[var(--text-subtle)] uppercase tracking-wider flex items-center justify-between bg-[var(--surface-lowest)]">
                  <span>Candidate Entities</span>
                  {isSearching && (
                    <span className="animate-pulse" style={{ color: 'var(--primary-text)' }}>
                      Searching...
                    </span>
                  )}
                </div>

                {searchResults.map((ent) => (
                  <button
                    type="button"
                    key={ent.id}
                    onClick={() => {
                      setFocusEntityId(ent.id);
                      setIsSearchOpen(false);
                      setSearchQuery('');
                    }}
                    className="w-full text-left px-3 py-2.5 hover:bg-[var(--surface-hover)] flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] last:border-0 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {ent.type === 'Module' && (
                        <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: c.module }} />
                      )}
                      {ent.type === 'ConfigKey' && (
                        <Key className="w-3.5 h-3.5 shrink-0" style={{ color: c.configKey }} />
                      )}
                      {ent.type !== 'Module' && ent.type !== 'ConfigKey' && (
                        <FileCode className="w-3.5 h-3.5 shrink-0" style={{ color: c.file }} />
                      )}
                      <div className="min-w-0">
                        <span className="font-semibold text-[var(--text)] block truncate">
                          {ent.label}
                        </span>
                        {ent.path && (
                          <span className="text-[var(--text-subtle)] text-[10px] block truncate">
                            {ent.path}
                          </span>
                        )}
                      </div>
                    </div>

                    <span
                      className="text-[10px] px-2 py-0.5 rounded-md border shrink-0"
                      style={{
                        backgroundColor: 'var(--primary-soft)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--primary-text)',
                      }}
                    >
                      Focus Subgraph
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: View Switcher & Canvas Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-[var(--surface-lowest)] p-0.5 rounded-xl border border-[var(--border)] text-xs font-mono">
              <button
                type="button"
                onClick={() => setViewMode('graph')}
                style={
                  viewMode === 'graph'
                    ? {
                        backgroundColor: 'var(--primary)',
                        color: 'var(--accent-contrast)',
                      }
                    : undefined
                }
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-[9px] transition-all cursor-pointer ${
                  viewMode === 'graph'
                    ? 'font-semibold shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
                title="Interactive connected node graph"
              >
                <Workflow className="w-3.5 h-3.5" />
                <span>Visual</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode('list')}
                style={
                  viewMode === 'list'
                    ? {
                        backgroundColor: 'var(--primary)',
                        color: 'var(--accent-contrast)',
                      }
                    : undefined
                }
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-[9px] transition-all cursor-pointer ${
                  viewMode === 'list'
                    ? 'font-semibold shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
                title="Accessible Screen-Reader Ready List View"
              >
                <Table className="w-3.5 h-3.5" />
                <span>Accessible List</span>
              </button>
            </div>

            {viewMode === 'graph' && (
              <button
                type="button"
                onClick={handleFitView}
                className="flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-xl bg-[var(--surface-lowest)] hover:bg-[var(--surface-hover)] text-[var(--text-muted)] hover:text-[var(--text)] border border-[var(--border)] hover:border-[var(--border-strong)] text-xs font-mono transition-all cursor-pointer"
                title="Fit graph to screen"
              >
                <Focus className="w-3.5 h-3.5" style={{ color: 'var(--secondary)' }} />
                <span className="hidden xl:inline">Fit</span>
              </button>
            )}

            {focusEntityId && focusEntityId !== questionEntityId && (
              <button
                type="button"
                onClick={() => setFocusEntityId(questionEntityId)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-xl border text-xs font-mono transition-colors cursor-pointer"
                style={{
                  backgroundColor: 'var(--primary-soft)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text)',
                }}
                title={
                  questionEntityId
                    ? 'Return to the entity from the latest question'
                    : 'Return to the full repository graph'
                }
              >
                <RotateCcw className="w-3 h-3" />
                <span>{questionEntityId ? 'Question Entity' : 'Full Graph'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Node Type Filter Chips Strip (wraps cleanly without horizontal clipping at 1280/1440px) */}
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 pt-2 mt-2 pb-0.5 border-t border-[var(--border-subtle)] text-xs font-mono">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="text-[10px] text-[var(--text-subtle)] uppercase tracking-wider flex items-center gap-1 mr-0.5 shrink-0">
            <Filter className="w-3 h-3" style={{ color: 'var(--primary)' }} /> Filters:
          </span>

          {filterChips.map((chip) => {
            const active = filters[chip.key];
            const count = typeCounts[chip.key];
            return (
              <button
                type="button"
                key={chip.key}
                onClick={() => toggleFilter(chip.key)}
                aria-pressed={active}
                className={`px-2 py-0.5 min-h-[25px] shrink-0 whitespace-nowrap rounded-lg border inline-flex items-center gap-1 transition-all cursor-pointer text-[10.5px] ${
                  active
                    ? 'bg-[var(--surface-raised)] text-[var(--text)] border-[var(--border-strong)] shadow-sm font-medium'
                    : 'bg-[var(--surface-lowest)] text-[var(--text-subtle)] border-[var(--border-subtle)] hover:text-[var(--text-muted)] hover:border-[var(--border)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full shrink-0 transition-opacity"
                  style={{
                    backgroundColor: chip.activeDot,
                    opacity: active ? 1 : 0.35,
                  }}
                />
                <span style={{ color: active ? chip.activeDot : 'currentColor' }}>
                  {chip.icon}
                </span>
                <span>{chip.label}</span>
                {effectiveGraphData && count > 0 && (
                  <span
                    className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[9px] tabular-nums ${
                      active
                        ? 'bg-[var(--surface-lowest)] text-[var(--text-muted)]'
                        : 'bg-[var(--surface)] text-[var(--text-subtle)]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
          </div>

          {import.meta.env.DEV && (
            <div className="ml-auto shrink-0 whitespace-nowrap flex items-center gap-1.5 text-[10px] text-[var(--text-subtle)]">
              <span className="uppercase tracking-wider">Test States:</span>
              <button
                type="button"
                onClick={() => setSimulateOffline((o) => !o)}
                className={`px-2 py-0.5 min-h-[25px] rounded-md border text-[10px] font-mono transition-colors cursor-pointer ${
                  simulateOffline
                    ? 'status-badge-rejected font-bold'
                    : 'bg-[var(--surface-lowest)] text-[var(--text-subtle)] border-[var(--border-subtle)] hover:text-[var(--text)]'
                }`}
              >
                {simulateOffline ? 'Reset Online' : 'Simulate 503'}
              </button>
              <button
                type="button"
                onClick={() => setSimulateTruncated((t) => !t)}
                className={`px-2 py-0.5 min-h-[25px] rounded-md border text-[10px] font-mono transition-colors cursor-pointer ${
                  simulateTruncated
                    ? 'badge-violet font-bold'
                    : 'bg-[var(--surface-lowest)] text-[var(--text-subtle)] border-[var(--border-subtle)] hover:text-[var(--text)]'
                }`}
              >
                {simulateTruncated ? 'Reset Ceiling' : 'Simulate Truncated'}
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Active Question Sub-banner */}
      {activeQuestion && (
        <div
          className="shrink-0 border-b border-[var(--border-subtle)] px-4 sm:px-5 py-1 flex items-center gap-2.5"
          style={{ backgroundColor: 'var(--primary-soft)' }}
        >
          <span
            className="text-[10px] font-mono uppercase tracking-wider font-semibold shrink-0 inline-flex items-center gap-1.5"
            style={{ color: 'var(--primary-text)' }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: 'var(--primary)' }}
            />
            Graph for latest question:
          </span>
          <p className="truncate text-xs font-mono text-[var(--text)]">
            {activeQuestion.question}
          </p>
        </div>
      )}

      {/* Main Content Area: Illuminated Star-Chart / Archival Drafting Map */}
      <div
        className="flex-1 min-h-0 relative flex overflow-hidden"
        style={{ backgroundImage: palette.vignette }}
      >
        {effectiveIsLoading ? (
          <GraphSkeleton focusEntityId={focusEntityId} />
        ) : effectiveIsGraphOffline ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center z-10">
            <div
              className="max-w-md w-full rounded-2xl border p-7 shadow-2xl backdrop-blur-xl space-y-4"
              style={{
                backgroundColor: 'var(--surface-glass)',
                borderColor: 'var(--rose-border, var(--border))',
              }}
            >
              <div
                className="mx-auto w-14 h-14 rounded-2xl border flex items-center justify-center status-badge-rejected"
              >
                <Database className="w-7 h-7" />
              </div>

              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-mono font-semibold status-badge-rejected">
                  HTTP 503 • Graph Service Offline
                </div>
                <h2 className="text-xl font-serif font-normal text-[var(--text)] tracking-tight">
                  Graph Database Engine Unavailable
                </h2>
                <p className="text-xs font-sans text-[var(--text-muted)] leading-relaxed">
                  The graph query service (Neo4j) is currently offline, unconfigured, or unreachable.
                  CodeWhy&apos;s local SQLite store remains operational for questions and decision timelines.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSimulateOffline(false);
                  setReloadToken((token) => token + 1);
                }}
                className="dev-btn-primary inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-mono cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry Connection</span>
              </button>
            </div>
          </div>
        ) : effectiveErrorMessage ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center z-10">
            <div
              className="max-w-md w-full rounded-2xl border p-7 shadow-2xl backdrop-blur-xl space-y-4"
              style={{
                backgroundColor: 'var(--surface-glass)',
                borderColor: 'var(--amber-border, var(--border))',
              }}
            >
              <div className="mx-auto w-12 h-12 rounded-2xl border flex items-center justify-center status-badge-unresolved">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[var(--text)] font-mono">
                  {effectiveErrorMessage}
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Try returning to the full repository graph or retrying the request.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setFocusEntityId(null);
                    setReloadToken((token) => token + 1);
                  }}
                  className="dev-btn-primary px-3.5 py-2 text-xs font-mono cursor-pointer"
                >
                  Return to Full Graph
                </button>
                <button
                  type="button"
                  onClick={() => setReloadToken((token) => token + 1)}
                  className="dev-btn-secondary px-3.5 py-2 text-xs font-mono cursor-pointer"
                >
                  Retry
                </button>
              </div>
            </div>
          </div>
        ) : !effectiveGraphData || effectiveGraphData.nodes.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center z-10">
            <div
              className="max-w-md w-full rounded-2xl border border-[var(--border)] p-7 shadow-2xl backdrop-blur-xl space-y-4"
              style={{ backgroundColor: 'var(--surface-glass)' }}
            >
              <div
                className="mx-auto w-12 h-12 rounded-2xl border flex items-center justify-center"
                style={{
                  backgroundColor: 'var(--secondary-soft)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--secondary-text)',
                }}
              >
                <GitFork className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-serif text-[var(--text)]">
                  No graph data returned
                </h3>
                <p className="text-xs font-sans text-[var(--text-muted)] leading-relaxed">
                  This repository returned no nodes. Search for an entity, or reload the graph.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReloadToken((token) => token + 1)}
                className="dev-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-mono cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reload Graph</span>
              </button>
            </div>
          </div>
        ) : visibleNodesList.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center z-10">
            <div
              className="max-w-sm w-full rounded-2xl border border-[var(--border)] p-6 shadow-2xl backdrop-blur-xl space-y-3"
              style={{ backgroundColor: 'var(--surface-glass)' }}
            >
              <Filter className="w-7 h-7 mx-auto" style={{ color: 'var(--primary)' }} />
              <h3 className="text-sm font-semibold text-[var(--text)] font-mono">
                All nodes hidden by filters
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                {effectiveGraphData.nodes.length} nodes are available in this graph. Enable a node type to inspect them.
              </p>
              <button
                type="button"
                onClick={() => setFilters(DEFAULT_FILTERS)}
                className="dev-btn-primary px-3.5 py-1.5 text-xs font-mono cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          </div>
        ) : viewMode === 'list' ? (
          /* Accessible Screen-Reader Friendly List View */
          <div className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6 w-full max-w-7xl mx-auto space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3.5">
              <div>
                <h2 className="text-sm font-mono font-semibold uppercase text-[var(--text)] tracking-wider">
                  Accessible Node &amp; Relationship View
                </h2>
                <p className="text-xs text-[var(--text-muted)] font-mono mt-0.5 tabular-nums">
                  Tabular inventory of {visibleNodesList.length} visible graph nodes and {visibleEdgesList.length} relationships
                </p>
              </div>

              <span
                className="text-[11px] font-mono px-2.5 py-1 rounded-full border"
                style={{
                  backgroundColor: 'var(--primary-soft)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--primary-text)',
                }}
              >
                ARIA Accessible
              </span>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-x-auto text-xs font-mono shadow-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-lowest)] text-[var(--text-subtle)] text-[10px] uppercase tracking-wider">
                    <th className="py-3 px-4">Node Label &amp; ID</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">State / Property</th>
                    <th className="py-3 px-4">Connections</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-[var(--text-muted)]">
                  {visibleNodesList.map((node) => {
                    const deg = nodeDegrees.get(node.id) ?? { inCount: 0, outCount: 0 };
                    const meta = getNodeVisualMeta(node, palette, 'w-3 h-3 shrink-0');
                    const isRowSelected = selectedNode?.id === node.id;
                    return (
                      <tr
                        key={node.id}
                        onClick={() => setSelectedNode(node)}
                        style={
                          isRowSelected
                            ? { backgroundColor: 'var(--primary-soft)' }
                            : undefined
                        }
                        className={`transition-colors cursor-pointer ${
                          isRowSelected ? '' : 'hover:bg-[var(--surface-hover)]/60'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[var(--text)] flex items-center gap-2">
                            {meta.icon}
                            <span>{node.label}</span>
                          </div>
                          <div className="text-[10px] text-[var(--text-subtle)] mt-0.5 pl-5">
                            {node.id}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] text-[var(--text)]"
                            style={{
                              backgroundColor: meta.accentSoft,
                              borderColor: meta.accentBorder,
                            }}
                          >
                            {meta.badgeText}
                          </span>
                        </td>
                        <td className="py-3 px-4 space-y-1">
                          {node.props?.state && (
                            <span
                              className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-semibold ${decisionStateBadgeClass(
                                String(node.props.state),
                              )}`}
                            >
                              {String(node.props.state)}
                            </span>
                          )}
                          {node.props?.path && (
                            <span className="text-[10px] text-[var(--text-muted)] block truncate max-w-xs">
                              {String(node.props.path)}
                            </span>
                          )}
                          {node.props?.number !== undefined && (
                            <span
                              className="text-[10px] block"
                              style={{ color: c.pullRequest }}
                            >
                              PR #{String(node.props.number)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[11px] tabular-nums whitespace-nowrap">
                          <span className="text-[var(--text)]">{deg.inCount}</span>
                          <span className="text-[var(--text-subtle)]"> in • </span>
                          <span className="text-[var(--text)]">{deg.outCount}</span>
                          <span className="text-[var(--text-subtle)]"> out</span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedNode(node);
                            }}
                            className="dev-btn-secondary px-2.5 py-1 text-[10px] cursor-pointer"
                          >
                            Inspect
                          </button>
                          {node.type === 'Decision' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveDecisionDrawerId(node.id);
                              }}
                              className="dev-btn-primary px-2.5 py-1 text-[10px] cursor-pointer"
                            >
                              Drawer
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* Interactive React Flow Canvas (Star-Chart / Archival Drafting Map) */
          <GraphPaletteContext.Provider value={palette}>
          <div className="flex-1 min-w-0 w-full h-full min-h-[320px] relative">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onPaneClick={() => setSelectedNode(null)}
              onInit={(instance) => {
                rfInstanceRef.current = instance;
              }}
              nodeTypes={nodeTypes}
              nodesDraggable
              panOnDrag
              zoomOnScroll
              fitView
              fitViewOptions={{ padding: 0.22, minZoom: 0.45, maxZoom: 1.0 }}
              minZoom={0.25}
              maxZoom={2.5}
              defaultViewport={{ x: 0, y: 0, zoom: 1 }}
              style={{ backgroundColor: 'transparent' }}
              proOptions={{ hideAttribution: true }}
            >
              <Background
                variant={palette.gridVariant}
                color={palette.gridColor}
                gap={palette.gridGap}
                size={palette.gridSize}
              />
              <Controls
                className="codewhy-flow-controls"
                showInteractive={false}
                showFitView={false}
              />
            </ReactFlow>

            {/* Floating Collapsible Legend */}
            <div className="absolute left-14 bottom-3 z-20 max-w-[calc(100%-4.5rem)]">
              <div
                className="rounded-xl border border-[var(--border)] backdrop-blur-xl shadow-lg px-3.5 py-2 text-[10px] font-mono text-[var(--text-muted)]"
                style={{ backgroundColor: 'var(--surface-glass)' }}
              >
                <div className="flex items-center justify-between gap-4">
                  <span className="uppercase font-semibold tracking-wider text-[var(--text)]">
                    Legend
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsLegendOpen((prev) => !prev)}
                    style={{ color: 'var(--primary-text)' }}
                    className="hover:text-[var(--text)] inline-flex items-center gap-0.5 cursor-pointer transition-colors"
                    aria-expanded={isLegendOpen}
                  >
                    <span>{isLegendOpen ? 'Hide' : 'Show'}</span>
                    {isLegendOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
                  </button>
                </div>
                {isLegendOpen && (
                  <div className="mt-2 pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-x-4 gap-y-1.5">
                    <span className="flex items-center gap-1.5 text-[var(--text)]">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.active }} />
                      Active
                    </span>
                    <span className="flex items-center gap-1.5 text-[var(--text)]">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.superseded }} />
                      Superseded
                    </span>
                    <span className="flex items-center gap-1.5 text-[var(--text)]">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.rejected }} />
                      Rejected
                    </span>
                    <span className="flex items-center gap-1.5 text-[var(--text)]">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.unresolved }} />
                      Unresolved
                    </span>
                    <span className="flex items-center gap-1.5 text-[var(--text)]">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.file }} />
                      Source File
                    </span>
                    <span className="flex items-center gap-1.5 text-[var(--text)]">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.pullRequest }} />
                      Pull Request
                    </span>
                    <span className="flex items-center gap-1.5 text-[var(--text)]">
                      <span
                        className="w-4 border-t-2 border-dashed"
                        style={{ borderColor: palette.edges.SUPERSEDES.color }}
                      />
                      SUPERSEDES
                    </span>
                    <span className="flex items-center gap-1.5 text-[var(--text)]">
                      <span
                        className="w-4 border-t-2"
                        style={{ borderColor: palette.edges.GOVERNS.color }}
                      />
                      GOVERNS
                    </span>
                    <span className="flex items-center gap-1.5 text-[var(--text)]">
                      <span
                        className="w-4 border-t-2"
                        style={{ borderColor: palette.edges.DECIDED_IN.color }}
                      />
                      DECIDED_IN
                    </span>
                    <span className="flex items-center gap-1.5 text-[var(--text)]">
                      <span
                        className="w-4 border-t-2"
                        style={{ borderColor: palette.edges.SUPPORTED_BY.color }}
                      />
                      SUPPORTED_BY
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Subtle interaction hint pill (top-right so it never collides with bottom Legend bar) */}
            {!selectedNode && (
              <div
                className="pointer-events-none hidden md:flex items-center gap-2 absolute right-3 top-3 z-10 px-3 py-1.5 rounded-full border border-[var(--border-subtle)] backdrop-blur-md text-[10px] font-mono text-[var(--text-subtle)]"
                style={{ backgroundColor: 'var(--surface-glass)' }}
              >
                <span>Click node to isolate neighborhood</span>
                <span>·</span>
                <span>Drag to rearrange</span>
              </div>
            )}
          </div>
          </GraphPaletteContext.Provider>
        )}

        {/* Specimen Inspector Panel: docked side-by-side in List view, floating glass overlay in Graph view */}
        {selectedNode && selectedMeta && (
          <aside
            aria-label={`Node inspector for ${selectedNode.label}`}
            className={
              viewMode === 'list'
                ? 'relative shrink-0 w-80 lg:w-[380px] max-w-[45vw] h-full border-l border-[var(--border-strong)] backdrop-blur-2xl overflow-hidden z-20 flex flex-col shadow-xl select-text'
                : 'absolute right-4 top-4 bottom-4 w-80 sm:w-[392px] max-w-[calc(100%-2rem)] border border-[var(--border-strong)] rounded-2xl backdrop-blur-2xl overflow-hidden z-30 flex flex-col shadow-2xl select-text'
            }
            style={{ backgroundColor: 'var(--surface-glass)' }}
          >
            {/* Accent top border */}
            <span
              aria-hidden="true"
              className="h-[2px] w-full shrink-0"
              style={{
                background: `linear-gradient(90deg, ${selectedMeta.accent} 0%, transparent 100%)`,
              }}
            />

            {/* Sticky Inspector Header */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)] shrink-0">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-2 font-semibold">
                {selectedMeta.icon}
                <span>Node Inspection</span>
              </span>
              <button
                type="button"
                onClick={() => setSelectedNode(null)}
                aria-label="Collapse node inspector"
                className="p-1.5 rounded-lg hover:bg-[var(--surface-hover)] text-[var(--text-subtle)] hover:text-[var(--text)] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
              {/* Identity Block */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="text-[10px] font-mono px-2 py-0.5 rounded-md border font-semibold inline-flex items-center gap-1.5 text-[var(--text)]"
                    style={{
                      backgroundColor: selectedMeta.accentSoft,
                      borderColor: selectedMeta.accentBorder,
                    }}
                  >
                    {selectedNode.type}
                    {selectedNode.props?.entity_type ? ` · ${String(selectedNode.props.entity_type)}` : ''}
                  </span>
                  {selectedNode.props?.state && (
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-md border font-semibold ${decisionStateBadgeClass(
                        String(selectedNode.props.state),
                      )}`}
                    >
                      {String(selectedNode.props.state)}
                    </span>
                  )}
                </div>

                <h3 className="text-[16px] font-semibold font-display text-[var(--text)] leading-snug tracking-[-0.015em] break-words">
                  {selectedNode.label}
                </h3>

                <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--surface-lowest)] border border-[var(--border-subtle)] text-[11px] font-mono">
                  <code className="truncate" style={{ color: 'var(--primary-text)' }} title={selectedNode.id}>
                    {selectedNode.id}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopyNodeId(selectedNode.id)}
                    aria-label="Copy node ID"
                    className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] text-[var(--text-subtle)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    {copyStatus === 'copied' ? (
                      <>
                        <Check className="w-3 h-3" style={{ color: c.active }} />
                        <span style={{ color: c.active }}>Copied</span>
                      </>
                    ) : copyStatus === 'failed' ? (
                      <span style={{ color: c.rejected }}>Failed</span>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Quote / Provenance highlight if present */}
              {selectedNode.props?.quote && (
                <div className="space-y-1.5">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-subtle)] flex items-center gap-1.5 font-semibold">
                    <Quote className="w-3 h-3" style={{ color: 'var(--primary)' }} />
                    Provenance Quote
                  </span>
                  <blockquote
                    className="p-3 rounded-xl bg-[var(--surface-lowest)] border-l-2 text-xs font-serif text-[var(--text-muted)] leading-relaxed italic"
                    style={{ borderColor: 'var(--primary)' }}
                  >
                    &ldquo;{String(selectedNode.props.quote)}&rdquo;
                  </blockquote>
                </div>
              )}

              {/* Properties Grid */}
              <div className="space-y-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-subtle)] block font-semibold">
                  Returned Properties
                </span>
                <div className="rounded-xl bg-[var(--surface-lowest)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] text-xs font-mono">
                  {selectedPropsEntries.length > 0 ? (
                    selectedPropsEntries
                      .filter(([k]) => k !== 'quote')
                      .map(([k, v]) => (
                        <div key={k} className="px-3 py-2 flex items-start justify-between gap-3">
                          <span className="text-[var(--text-subtle)] text-[11px] shrink-0">
                            {k}
                          </span>
                          <span
                            className="text-[var(--text)] text-[11px] text-right break-all"
                            title={String(v)}
                          >
                            {typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v)}
                          </span>
                        </div>
                      ))
                  ) : (
                    <div className="px-3 py-2.5 text-[var(--text-subtle)] text-[11px]">
                      No extra properties recorded
                    </div>
                  )}
                </div>
              </div>

              {/* Interactive Connected Neighbors */}
              <div className="space-y-2.5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-subtle)] block font-semibold">
                  Connected Neighbors ({connectedDetails.inbound.length + connectedDetails.outbound.length})
                </span>

                {connectedDetails.inbound.length === 0 && connectedDetails.outbound.length === 0 ? (
                  <p className="text-[11px] font-mono text-[var(--text-subtle)] px-3 py-2.5 rounded-xl bg-[var(--surface-lowest)] border border-[var(--border-subtle)]">
                    No connected edges returned in this subgraph.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {connectedDetails.inbound.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-[9px] font-mono uppercase tracking-wider text-[var(--text-subtle)] inline-flex items-center gap-1">
                          <ArrowDownLeft className="w-3 h-3" />
                          Inbound ({connectedDetails.inbound.length})
                        </span>
                        <div className="space-y-1.5">
                          {connectedDetails.inbound.map((edge, i) => {
                            const neighbor = nodesById.get(edge.source);
                            const edgeMeta = getEdgeMeta(edge.type, palette);
                            const isHiddenType =
                              neighbor &&
                              (neighbor.type as FilterKey) in filters &&
                              !filters[neighbor.type as FilterKey];
                            return (
                              <button
                                type="button"
                                key={`in-${edge.source}-${edge.type}-${i}`}
                                onClick={() => handleJumpToNode(edge.source)}
                                className="w-full text-left p-2.5 rounded-xl bg-[var(--surface-lowest)] hover:bg-[var(--surface-hover)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] transition-all cursor-pointer group space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className="text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded border"
                                    style={{
                                      color: edgeMeta.color,
                                      borderColor: hexWithAlpha(edgeMeta.color, 0.34),
                                      backgroundColor: hexWithAlpha(edgeMeta.color, 0.12),
                                    }}
                                  >
                                    {edge.type}
                                  </span>
                                  {isHiddenType && (
                                    <span className="text-[9px] font-mono" style={{ color: 'var(--primary-text)' }}>
                                      Click to reveal
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-mono text-[var(--text)] truncate">
                                    {neighbor?.label ?? shortNodeId(edge.source)}
                                  </span>
                                  <ArrowUpRight className="w-3 h-3 text-[var(--text-subtle)] shrink-0" />
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {connectedDetails.outbound.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-[9px] font-mono uppercase tracking-wider text-[var(--text-subtle)] inline-flex items-center gap-1">
                          <ArrowUpRight className="w-3 h-3" />
                          Outbound ({connectedDetails.outbound.length})
                        </span>
                        <div className="space-y-1.5">
                          {connectedDetails.outbound.map((edge, i) => {
                            const neighbor = nodesById.get(edge.target);
                            const edgeMeta = getEdgeMeta(edge.type, palette);
                            const isHiddenType =
                              neighbor &&
                              (neighbor.type as FilterKey) in filters &&
                              !filters[neighbor.type as FilterKey];
                            return (
                              <button
                                type="button"
                                key={`out-${edge.target}-${edge.type}-${i}`}
                                onClick={() => handleJumpToNode(edge.target)}
                                className="w-full text-left p-2.5 rounded-xl bg-[var(--surface-lowest)] hover:bg-[var(--surface-hover)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] transition-all cursor-pointer group space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className="text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded border"
                                    style={{
                                      color: edgeMeta.color,
                                      borderColor: hexWithAlpha(edgeMeta.color, 0.34),
                                      backgroundColor: hexWithAlpha(edgeMeta.color, 0.12),
                                    }}
                                  >
                                    {edge.type}
                                  </span>
                                  {isHiddenType && (
                                    <span className="text-[9px] font-mono" style={{ color: 'var(--primary-text)' }}>
                                      Click to reveal
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-mono text-[var(--text)] truncate">
                                    {neighbor?.label ?? shortNodeId(edge.target)}
                                  </span>
                                  <ArrowUpRight className="w-3 h-3 text-[var(--text-subtle)] shrink-0" />
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Sticky Action Footer */}
            <div className="px-5 py-3.5 border-t border-[var(--border)] bg-[var(--surface-lowest)]/70 space-y-2 text-xs font-mono shrink-0">
              {selectedNode.type === 'Decision' && (
                <button
                  type="button"
                  onClick={() => setActiveDecisionDrawerId(selectedNode.id)}
                  className="dev-btn-primary w-full py-2.5 px-3 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Open Full Decision Drawer</span>
                </button>
              )}

              {selectedNode.type === 'CodeEntity' && (
                <button
                  type="button"
                  onClick={() => setFocusEntityId(selectedNode.id)}
                  style={{
                    backgroundColor: 'var(--secondary-soft)',
                    borderColor: 'var(--secondary)',
                    color: 'var(--text)',
                  }}
                  className="w-full py-2.5 px-3 rounded-xl border font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Workflow className="w-3.5 h-3.5" style={{ color: 'var(--secondary-text)' }} />
                  <span>Focus Subgraph on this Entity</span>
                </button>
              )}

              {viewMode === 'graph' && visibleNodeIds.has(selectedNode.id) && (
                <button
                  type="button"
                  onClick={() => centerOnNode(selectedNode.id)}
                  className="dev-btn-secondary w-full py-2 px-3 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>Center Viewport on Node</span>
                </button>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Shared Decision Detail Drawer */}
      <DecisionDrawer
        decisionId={activeDecisionDrawerId}
        onClose={() => setActiveDecisionDrawerId(null)}
      />
    </div>
  );
};
