import React from 'react';
import { ArrowRight, Filter, Quote, ShieldCheck } from 'lucide-react';

interface Act {
  num: string;
  eyebrow: string;
  title: string;
  accentWord: string;
  desc: string;
  detail: string;
  badge: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  tone: 'primary' | 'secondary';
}

const ACTS: Act[] = [
  {
    num: '01',
    eyebrow: 'Target Excavation',
    title: 'Excavate PR',
    accentWord: 'noise',
    desc: 'Clones repository history into a resumable local SQLite cache and discards bot bumps, lint-only churn, and mechanical merges while preserving every revert.',
    detail: '8 heuristic detectors · SHA-256 deduplication · AST entity linking',
    badge: 'Git + SQLite',
    icon: Filter,
    tone: 'primary',
  },
  {
    num: '02',
    eyebrow: 'Verbatim Gate',
    title: 'Verify verbatim',
    accentWord: 'quotes',
    desc: 'Mines pull request debates, review threads, and ADRs through a mandatory character-level substring gate. Unverified claims are rejected before indexing.',
    detail: 'Character-exact quote match · Source-linked provenance · Zero fabrication',
    badge: 'Substring Gate',
    icon: Quote,
    tone: 'secondary',
  },
  {
    num: '03',
    eyebrow: 'Pre-Change Guard',
    title: 'Guard before you',
    accentWord: 'change',
    desc: 'Connects supersession chains (REVERTS, SUPERSEDES, RELIES_ON) into an actionable knowledge graph and refuses honestly whenever history was never recorded.',
    detail: '4-gate refusal pipeline · Live impact brief · Who to ask',
    badge: 'Knowledge Graph',
    icon: ShieldCheck,
    tone: 'primary',
  },
];

export const ArcheologyWorkflow: React.FC = () => {
  return (
    <section
      aria-label="Code archeology workflow"
      className="relative py-20 lg:py-24 px-5 sm:px-8 lg:px-12 border-t"
      style={{
        borderColor: 'var(--border)',
        background: 'transparent',
      }}
    >
      <div className="max-w-6xl mx-auto">
        {/* Editorial Section Header */}
        <div
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end pb-12 mb-12 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="lg:col-span-7">
            <p
              className="font-mono text-[10px] uppercase tracking-[0.2em] mb-3 flex items-center gap-2"
              style={{ color: 'var(--primary)' }}
            >
              <span
                aria-hidden="true"
                className="inline-block w-4 h-px"
                style={{ backgroundColor: 'var(--primary)' }}
              />
              Method · Three-Act Pipeline
            </p>
            <h2
              className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.04]"
              style={{
                fontFamily: 'var(--font-display)',
                color: 'var(--text)',
              }}
            >
              From raw commits to{' '}
              <em
                className="font-normal"
                style={{
                  fontFamily: 'var(--font-serif)',
                  fontStyle: 'italic',
                  color: 'var(--primary)',
                }}
              >
                verified
              </em>{' '}
              provenance.
            </h2>
          </div>

          <div className="lg:col-span-5 lg:text-right">
            <p
              className="text-sm leading-relaxed max-w-md lg:ml-auto"
              style={{ color: 'var(--text-muted)' }}
            >
              Every answer passes through deterministic filtering, character-verified quote extraction, and temporal lineage tracking.
            </p>
          </div>
        </div>

        {/* 3-Act Hairline Architectural Columns */}
        <div
          className="grid grid-cols-1 md:grid-cols-3 border rounded-2xl overflow-hidden"
          style={{
            borderColor: 'var(--border)',
            backgroundColor: 'var(--surface-glass)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
          }}
        >
          {ACTS.map((act, idx) => {
            const Icon = act.icon;
            const accent = act.tone === 'primary' ? 'var(--primary)' : 'var(--secondary)';
            const accentSoft =
              act.tone === 'primary'
                ? 'var(--primary-soft, rgba(224, 159, 90, 0.12))'
                : 'var(--secondary-soft, rgba(58, 209, 197, 0.12))';

            return (
              <article
                key={act.num}
                className={`group relative p-7 lg:p-8 flex flex-col justify-between transition-colors duration-200 ${
                  idx < ACTS.length - 1 ? 'border-b md:border-b-0 md:border-r' : ''
                }`}
                style={{
                  borderColor: 'var(--border)',
                }}
              >
                {/* Hover hairline top rule */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-[2px] opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                  style={{ backgroundColor: accent }}
                />

                <div>
                  <div className="flex items-start justify-between gap-4 mb-6">
                    <span
                      className="text-6xl lg:text-7xl leading-none tracking-[-0.04em] select-none"
                      style={{
                        fontFamily: 'var(--font-serif)',
                        fontStyle: 'italic',
                        color: accent,
                        opacity: 0.9,
                      }}
                    >
                      {act.num}
                    </span>
                    <div
                      className="p-2.5 rounded-xl border transition-transform duration-200 group-hover:-translate-y-0.5"
                      style={{
                        backgroundColor: accentSoft,
                        borderColor: 'var(--border)',
                        color: accent,
                      }}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>

                  <p
                    className="font-mono text-[10px] uppercase tracking-[0.16em] mb-2"
                    style={{ color: 'var(--text-subtle)' }}
                  >
                    {act.eyebrow}
                  </p>

                  <h3
                    className="text-2xl font-bold tracking-[-0.025em] leading-[1.15] mb-3"
                    style={{
                      fontFamily: 'var(--font-display)',
                      color: 'var(--text)',
                    }}
                  >
                    {act.title}{' '}
                    <em
                      className="font-normal"
                      style={{
                        fontFamily: 'var(--font-serif)',
                        fontStyle: 'italic',
                        color: accent,
                      }}
                    >
                      {act.accentWord}
                    </em>
                  </h3>

                  <p
                    className="text-sm leading-relaxed mb-6"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {act.desc}
                  </p>
                </div>

                <div
                  className="pt-4 border-t space-y-2.5"
                  style={{ borderColor: 'var(--border-subtle, var(--border))' }}
                >
                  <p
                    className="font-mono text-[10.5px] leading-snug"
                    style={{ color: 'var(--text-subtle)' }}
                  >
                    {act.detail}
                  </p>
                  <div className="flex items-center justify-between">
                    <span
                      className="font-mono text-[10px] uppercase tracking-[0.14em] font-semibold"
                      style={{ color: accent }}
                    >
                      {act.badge}
                    </span>
                    {idx < ACTS.length - 1 && (
                      <ArrowRight
                        className="w-3.5 h-3.5 hidden md:block transition-transform duration-200 group-hover:translate-x-0.5"
                        style={{ color: 'var(--text-subtle)' }}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
