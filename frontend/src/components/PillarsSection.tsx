import React from 'react';
import { CheckCircle2, GitBranch, History, Quote, ShieldCheck, XCircle } from 'lucide-react';

interface ContrastRow {
  tag: string;
  title: string;
  summary: string;
  guessing: string;
  proof: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}

const CONTRAST_ROWS: ContrastRow[] = [
  {
    tag: '01 · RATIONALE',
    title: 'Excavate "Why", not just "Who"',
    summary:
      'Git blame names the author and timestamp but erases the trade-off. CodeWhy surfaces original pull request debates and architectural constraints.',
    guessing: 'git blame: author=alice date=2023-04-12 commit=8f9a2',
    proof: 'Verbatim PR debate: explicit None check preserves port 0 across HTTP/2 authority.',
    icon: History,
  },
  {
    tag: '02 · INTEGRITY',
    title: 'Character-Verified Quote Gate',
    summary:
      'Every cited quote is matched character-for-character against original PR threads, reviews, and documents before it can enter an answer.',
    guessing: 'Generic AI: "Configured for high-throughput concurrency…" (Unverified)',
    proof: 'Exact substring match verified against recorded PR review artifact.',
    icon: Quote,
  },
  {
    tag: '03 · LINEAGE',
    title: 'Reversals & Supersession Tracking',
    summary:
      'Decisions evolve. CodeWhy tracks which rulings were superseded, reverted, or reaffirmed so obsolete assumptions never masquerade as current truth.',
    guessing: 'Static search: Surfaces a reverted 2021 commit as active guidance.',
    proof: 'Temporal state machine marks superseded decisions and links the successor.',
    icon: GitBranch,
  },
  {
    tag: '04 · HONESTY',
    title: 'Principled 4-Gate Refusal',
    summary:
      'When history was never recorded or evidence conflicts, CodeWhy refuses explicitly with exact reason codes instead of inventing plausible fiction.',
    guessing: 'Naive RAG: Speculative low-confidence prose to avoid saying "unknown".',
    proof: 'Explicit refusal ("no_decision_path") with auditable evidence gaps.',
    icon: ShieldCheck,
  },
];

export const PillarsSection: React.FC = () => {
  return (
    <section
      aria-label="Verified proof versus guessing"
      className="relative py-20 lg:py-24 px-5 sm:px-8 lg:px-12 border-t"
      style={{
        borderColor: 'var(--border)',
        background: 'transparent',
      }}
    >
      <div className="max-w-6xl mx-auto">
        {/* Editorial Poster Header */}
        <div className="text-center max-w-3xl mx-auto mb-14">
          <p
            className="font-mono text-[10px] uppercase tracking-[0.22em] mb-3"
            style={{ color: 'var(--secondary)' }}
          >
            Architectural Principles · Evidence Standard
          </p>
          <h2
            className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.035em] leading-[1.02]"
            style={{
              fontFamily: 'var(--font-display)',
              color: 'var(--text)',
            }}
          >
            Proof over{' '}
            <em
              className="font-normal"
              style={{
                fontFamily: 'var(--font-serif)',
                fontStyle: 'italic',
                color: 'var(--primary)',
              }}
            >
              plausibility.
            </em>
          </h2>
          <p
            className="mt-4 text-sm sm:text-base leading-relaxed max-w-xl mx-auto"
            style={{ color: 'var(--text-muted)' }}
          >
            Teams lose institutional memory as engineers rotate. CodeWhy turns raw Git archives into a permanent, auditable record of why your system looks the way it does.
          </p>
        </div>

        {/* Specimen Contrast Ledger */}
        <div
          className="border rounded-2xl overflow-hidden"
          style={{
            borderColor: 'var(--border)',
            backgroundColor: 'var(--surface-glass)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
          }}
        >
          {/* Ledger Column Headers (desktop) */}
          <div
            className="hidden lg:grid lg:grid-cols-12 gap-6 px-8 py-3.5 border-b font-mono text-[10px] uppercase tracking-[0.18em]"
            style={{
              borderColor: 'var(--border)',
              backgroundColor: 'var(--surface-lowest)',
              color: 'var(--text-subtle)',
            }}
          >
            <div className="col-span-5">Principle</div>
            <div className="col-span-3" style={{ color: 'var(--rose)' }}>
              Without CodeWhy · Guesswork
            </div>
            <div className="col-span-4" style={{ color: 'var(--secondary)' }}>
              With CodeWhy · Verified Proof
            </div>
          </div>

          {CONTRAST_ROWS.map((row, idx) => {
            const Icon = row.icon;
            return (
              <div
                key={row.tag}
                className={`group grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 px-6 sm:px-8 py-7 items-center transition-colors duration-200 ${
                  idx < CONTRAST_ROWS.length - 1 ? 'border-b' : ''
                }`}
                style={{
                  borderColor: 'var(--border)',
                }}
              >
                {/* Principle */}
                <div className="lg:col-span-5 flex items-start gap-4">
                  <div
                    className="p-2.5 rounded-xl border shrink-0 mt-0.5"
                    style={{
                      backgroundColor: 'var(--surface-raised)',
                      borderColor: 'var(--border)',
                      color: 'var(--primary)',
                    }}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <p
                      className="font-mono text-[10px] tracking-[0.16em] uppercase mb-1"
                      style={{ color: 'var(--text-subtle)' }}
                    >
                      {row.tag}
                    </p>
                    <h3
                      className="text-lg font-bold tracking-[-0.02em] leading-snug mb-1"
                      style={{
                        fontFamily: 'var(--font-display)',
                        color: 'var(--text)',
                      }}
                    >
                      {row.title}
                    </h3>
                    <p
                      className="text-xs sm:text-[13px] leading-relaxed"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {row.summary}
                    </p>
                  </div>
                </div>

                {/* Unverified Guess */}
                <div
                  className="lg:col-span-3 rounded-xl px-3.5 py-3 border text-xs font-mono leading-relaxed flex items-start gap-2.5"
                  style={{
                    backgroundColor: 'var(--surface-lowest)',
                    borderColor: 'var(--border-subtle, var(--border))',
                    color: 'var(--text-subtle)',
                  }}
                >
                  <XCircle
                    className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-85"
                    style={{ color: 'var(--rose)' }}
                    aria-hidden="true"
                  />
                  <span className="line-through opacity-80">{row.guessing}</span>
                </div>

                {/* Verified Proof */}
                <div
                  className="lg:col-span-4 rounded-xl px-4 py-3 border-l-2 text-xs font-mono leading-relaxed flex items-start gap-2.5"
                  style={{
                    backgroundColor: 'var(--secondary-soft, rgba(58, 209, 197, 0.08))',
                    borderColor: 'var(--secondary)',
                    color: 'var(--text)',
                  }}
                >
                  <CheckCircle2
                    className="w-3.5 h-3.5 shrink-0 mt-0.5"
                    style={{ color: 'var(--secondary)' }}
                    aria-hidden="true"
                  />
                  <span>{row.proof}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
