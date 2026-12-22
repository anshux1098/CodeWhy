import React, { useState, useMemo, useEffect } from 'react';
import type { GraphResponse, GraphNode } from '../types';
import {
  GitFork,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Filter,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react';

interface InlineGraphViewerProps {
  graph: GraphResponse | null;
  onSelectDecision?: (decisionId: string) => void;
  activeDecisionId?: string | null;
}

const NODE_COLOR_MAP: Record<string, string> = {
  Repository: 'var(--primary)',
  CodeEntity: 'var(--secondary)',
  File: 'var(--secondary)',
  Module: 'var(--secondary)',
  ConfigKey: 'var(--secondary-text)',
  Decision: 'var(--emerald)',
  PullRequest: 'var(--primary-text)',
  Commit: 'var(--secondary)',
  Person: 'var(--emerald-text)',
  Evidence: 'var(--amber)',
};

function getNodeAccent(node: GraphNode): string {
  if (node.type === 'Decision') {
    const state = String(node.props?.state || 'ACTIVE').toUpperCase();
    if (state === 'SUPERSEDED') return 'var(--slate)';
    if (state === 'REJECTED') return 'var(--rose)';
    if (state === 'UNRESOLVED') return 'var(--amber)';
    return 'var(--emerald)';
  }
  return NODE_COLOR_MAP[node.type] || 'var(--primary)';
}

function truncateLabel(text: string, max = 16): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export const InlineGraphViewer: React.FC<InlineGraphViewerProps> = ({
  graph,
  onSelectDecision,
  activeDecisionId,
}) => {
  const [zoom, setZoom] = useState(1);
  const [filterType, setFilterType] = useState<string>('ALL');
  const [isExpanded, setIsExpanded] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  const nodeTypes = useMemo(() => {
    if (!graph || !graph.nodes || graph.nodes.length === 0) return ['ALL'];
    const types = new Set(graph.nodes.map((n) => n.type));
    return ['ALL', ...Array.from(types)];
  }, [graph]);

  const layout = useMemo(() => {
    if (!graph || !graph.nodes || graph.nodes.length === 0) {
      return { positions: {} as Record<string, { x: number; y: number }>, width: 880, height: 520 };
    }
    const nodes = graph.nodes;
    const width = 880;
    const height = 520;
    const centerX = width / 2;
    const centerY = height / 2;

    const repoNodes = nodes.filter((n) => n.type === 'Repository');
    const entityNodes = nodes.filter(
      (n) => n.type === 'CodeEntity' || n.type === 'Module' || n.type === 'File' || n.type === 'ConfigKey',
    );
    const decisionNodes = nodes.filter((n) => n.type === 'Decision');
    const prNodes = nodes.filter((n) => n.type === 'PullRequest');
    const otherNodes = nodes.filter(
      (n) => !repoNodes.includes(n) && !entityNodes.includes(n) && !decisionNodes.includes(n) && !prNodes.includes(n),
    );

    const positions: Record<string, { x: number; y: number }> = {};

    repoNodes.forEach((n, idx) => {
      const offset = repoNodes.length > 1 ? (idx - (repoNodes.length - 1) / 2) * 120 : 0;
      positions[n.id] = { x: centerX + offset, y: centerY };
    });

    const r1 = 128;
    entityNodes.forEach((n, idx) => {
      const angle = (idx / (entityNodes.length || 1)) * 2 * Math.PI - Math.PI / 2;
      positions[n.id] = {
        x: centerX + r1 * 1.18 * Math.cos(angle),
        y: centerY + r1 * 0.92 * Math.sin(angle),
      };
    });

    const r2 = 218;
    decisionNodes.forEach((n, idx) => {
      const angle = (idx / (decisionNodes.length || 1)) * 2 * Math.PI + 0.35;
      positions[n.id] = {
        x: centerX + r2 * 1.2 * Math.cos(angle),
        y: centerY + r2 * 0.88 * Math.sin(angle),
      };
    });

    const outer = [...prNodes, ...otherNodes];
    const r3 = 310;
    outer.forEach((n, idx) => {
      const angle = (idx / (outer.length || 1)) * 2 * Math.PI + 0.65;
      positions[n.id] = {
        x: centerX + Math.min(365, r3 * 1.18) * Math.cos(angle),
        y: centerY + Math.min(215, r3 * 0.69) * Math.sin(angle),
      };
    });

    return { positions, width, height };
  }, [graph]);

  const filteredNodes = useMemo(
    () => (graph?.nodes ? graph.nodes.filter((n) => (filterType === 'ALL' ? true : n.type === filterType)) : []),
    [graph, filterType],
  );
  const visibleNodeIds = useMemo(() => new Set(filteredNodes.map((n) => n.id)), [filteredNodes]);
  const filteredEdges = useMemo(
    () => (graph?.edges ? graph.edges.filter((e) => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target)) : []),
    [graph, visibleNodeIds],
  );

  const focusNodeId = hoveredNodeId || activeDecisionId || null;
  const connectedIds = useMemo(() => {
    if (!focusNodeId) return null;
    const set = new Set<string>([focusNodeId]);
    filteredEdges.forEach((e) => {
      if (e.source === focusNodeId) set.add(e.target);
      if (e.target === focusNodeId) set.add(e.source);
    });
    return set;
  }, [focusNodeId, filteredEdges]);

  if (!graph || !graph.nodes || graph.nodes.length === 0) {
    return null;
  }

  const containerClass = isFullscreen
    ? 'fixed inset-4 z-[80] flex flex-col rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl overflow-hidden'
    : 'rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden transition-all';

  return (
    <>
      {isFullscreen && (
        <div
          className="fixed inset-0 z-[75] backdrop-blur-md"
          style={{ backgroundColor: 'color-mix(in srgb, var(--canvas) 78%, transparent)' }}
          onClick={() => setIsFullscreen(false)}
          aria-hidden="true"
        />
      )}

      <div className={containerClass}>
        {/* Header Bar */}
        <div
          className="px-4 py-3 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3 shrink-0 backdrop-blur-xl"
          style={{ backgroundColor: 'var(--surface-glass)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--primary-soft)',
                color: 'var(--primary-text)',
                borderColor: 'color-mix(in srgb, var(--primary) 34%, transparent)',
              }}
            >
              <GitFork className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3
                  className="text-xs font-semibold tracking-tight text-[var(--text)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Decision &amp; Provenance Graph
                </h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--surface-lowest)] text-[var(--text-muted)] border border-[var(--border)] tabular-nums">
                  {graph.nodes.length} nodes · {graph.edges.length} edges
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-subtle)] truncate">
                Structural traversal of entities, decisions, PRs, and provenance links
              </p>
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <label className="flex items-center gap-1.5 bg-[var(--surface-lowest)] px-2.5 py-1 rounded-lg border border-[var(--border)] hover:border-[var(--border-strong)] transition-colors">
              <Filter className="w-3 h-3 text-[var(--text-subtle)]" />
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                aria-label="Filter graph node types"
                className="bg-transparent text-[var(--text)] text-[11px] focus:outline-none cursor-pointer"
              >
                {nodeTypes.map((t) => (
                  <option key={t} value={t} className="bg-[var(--surface)] text-[var(--text)]">
                    {t === 'ALL' ? 'All types' : t}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-center gap-0.5 bg-[var(--surface-lowest)] p-0.5 rounded-lg border border-[var(--border)]">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(+(z - 0.15).toFixed(2), 0.6))}
                className="p-1.5 rounded-md hover:bg-[var(--surface-hover)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                title="Zoom Out"
                aria-label="Zoom out graph"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 text-[10px] text-[var(--text-subtle)] tabular-nums min-w-[38px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(+(z + 0.15).toFixed(2), 2))}
                className="p-1.5 rounded-md hover:bg-[var(--surface-hover)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                title="Zoom In"
                aria-label="Zoom in graph"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="p-1.5 rounded-md hover:bg-[var(--surface-hover)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                title="Reset Zoom"
                aria-label="Reset graph zoom"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>

            {!isFullscreen && (
              <button
                type="button"
                onClick={() => setIsExpanded((exp) => !exp)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--surface-lowest)] hover:bg-[var(--surface-hover)] text-[var(--text-muted)] hover:text-[var(--text)] border border-[var(--border)] transition-colors cursor-pointer"
              >
                <span>{isExpanded ? 'Compact' : 'Taller'}</span>
                {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsFullscreen((fs) => !fs)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer hover:bg-[var(--surface-hover)]"
              style={{
                backgroundColor: 'var(--primary-soft)',
                color: 'var(--primary-text)',
                borderColor: 'color-mix(in srgb, var(--primary) 34%, transparent)',
              }}
              title={isFullscreen ? 'Exit fullscreen' : 'Expand fullscreen'}
              aria-label={isFullscreen ? 'Exit fullscreen graph' : 'Open fullscreen graph'}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <X className="w-3.5 h-3.5" />
                </>
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Dual-Theme Drafting Canvas */}
        <div
          className={`relative w-full bg-[var(--surface-lowest)] overflow-hidden transition-all ${
            isFullscreen ? 'flex-1 min-h-0' : isExpanded ? 'h-[520px]' : 'h-[340px]'
          }`}
        >
          {/* Subtle Ambient Radial Glow */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, color-mix(in srgb, var(--primary) 10%, transparent) 0%, transparent 62%)',
            }}
          />

          <svg
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            className="relative w-full h-full select-none"
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: 'center center',
              transition: 'transform 160ms ease-out',
            }}
          >
            <defs>
              <pattern id="inline-graph-dots" width="24" height="24" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1" fill="var(--border)" />
              </pattern>
              <marker
                id="inline-arrow-default"
                viewBox="0 0 10 10"
                refX="22"
                refY="5"
                markerWidth="5.5"
                markerHeight="5.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--secondary)" opacity="0.85" />
              </marker>
              <marker
                id="inline-arrow-supersedes"
                viewBox="0 0 10 10"
                refX="22"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--primary)" />
              </marker>
            </defs>

            <rect width={layout.width} height={layout.height} fill="url(#inline-graph-dots)" />

            {/* Directional Edges */}
            <g className="edges">
              {filteredEdges.map((e, idx) => {
                const src = layout.positions[e.source];
                const tgt = layout.positions[e.target];
                if (!src || !tgt) return null;

                const isSupersedes = e.type === 'SUPERSEDES';
                const isHighlighted = !focusNodeId || e.source === focusNodeId || e.target === focusNodeId;

                return (
                  <line
                    key={`${e.source}-${e.target}-${e.type}-${idx}`}
                    x1={src.x}
                    y1={src.y}
                    x2={tgt.x}
                    y2={tgt.y}
                    stroke={isSupersedes ? 'var(--primary)' : 'var(--secondary)'}
                    strokeWidth={isHighlighted ? (isSupersedes ? 2 : 1.35) : 1}
                    strokeDasharray={isSupersedes ? '5 3' : undefined}
                    markerEnd={isSupersedes ? 'url(#inline-arrow-supersedes)' : 'url(#inline-arrow-default)'}
                    opacity={isHighlighted ? (isSupersedes ? 0.92 : 0.62) : 0.14}
                    style={{ transition: 'opacity 140ms ease, stroke-width 140ms ease' }}
                  />
                );
              })}
            </g>

            {/* Architectural Specimen Node Plates */}
            <g className="nodes">
              {filteredNodes.map((n) => {
                const pos = layout.positions[n.id] || { x: layout.width / 2, y: layout.height / 2 };
                const accent = getNodeAccent(n);
                const isDecision = n.type === 'Decision';
                const isSelected = activeDecisionId === n.id;
                const isHovered = hoveredNodeId === n.id;
                const isDimmed = connectedIds !== null && !connectedIds.has(n.id);

                const shortText = truncateLabel(n.label, isDecision ? 18 : 15);
                const plateWidth = Math.max(78, Math.min(142, shortText.length * 6.3 + 28));
                const plateHeight = isDecision ? 28 : 24;

                return (
                  <g
                    key={n.id}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    onMouseEnter={() => setHoveredNodeId(n.id)}
                    onMouseLeave={() => setHoveredNodeId((prev) => (prev === n.id ? null : prev))}
                    onClick={() => {
                      if (isDecision) {
                        onSelectDecision?.(n.id);
                      }
                    }}
                    className={isDecision ? 'cursor-pointer' : ''}
                    opacity={isDimmed ? 0.28 : 1}
                    style={{ transition: 'opacity 140ms ease' }}
                  >
                    <title>{`${n.type}: ${n.label}`}</title>

                    {(isSelected || isHovered) && (
                      <rect
                        x={-plateWidth / 2 - 4}
                        y={-plateHeight / 2 - 4}
                        width={plateWidth + 8}
                        height={plateHeight + 8}
                        rx={10}
                        fill="none"
                        stroke={accent}
                        strokeWidth={isSelected ? 2 : 1.2}
                        opacity={isSelected ? 0.85 : 0.55}
                      />
                    )}

                    {/* Plate Surface */}
                    <rect
                      x={-plateWidth / 2}
                      y={-plateHeight / 2}
                      width={plateWidth}
                      height={plateHeight}
                      rx={6}
                      fill="var(--surface)"
                      stroke={isSelected || isHovered ? accent : 'var(--border)'}
                      strokeWidth={isSelected ? 1.8 : 1.1}
                    />

                    {/* Semantic Top Rule */}
                    <line
                      x1={-plateWidth / 2 + 6}
                      y1={-plateHeight / 2 + 0.5}
                      x2={plateWidth / 2 - 6}
                      y2={-plateHeight / 2 + 0.5}
                      stroke={accent}
                      strokeWidth={1.6}
                      opacity={0.9}
                    />

                    {/* Status Dot */}
                    <circle
                      cx={-plateWidth / 2 + 12}
                      cy={0}
                      r={isDecision ? 3.8 : 3}
                      fill={accent}
                    />

                    {/* Node Label */}
                    <text
                      x={6}
                      y={3.5}
                      textAnchor="middle"
                      fill="var(--text)"
                      fontSize={isDecision ? '10' : '9.2'}
                      fontFamily="var(--font-mono)"
                      fontWeight={isDecision || isSelected ? 600 : 400}
                      className="pointer-events-none"
                    >
                      {shortText}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Compact Dual-Theme Legend */}
          <div
            className="absolute bottom-3 left-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 backdrop-blur-xl px-3 py-1.5 rounded-lg border border-[var(--border)] text-[10px] font-mono text-[var(--text-muted)]"
            style={{ backgroundColor: 'var(--surface-glass)' }}
          >
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--primary)' }} /> Repo
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--secondary)' }} /> Entity
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--emerald)' }} /> Active
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--slate)' }} /> Superseded
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--rose)' }} /> Rejected
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--amber)' }} /> Unresolved
            </span>
          </div>
        </div>
      </div>
    </>
  );
};
