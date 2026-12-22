import React from 'react';
import { Logo } from './Logo';
import { ShieldCheck, GitBranch, Layers } from 'lucide-react';

const CURRENT_YEAR = new Date().getFullYear();

export const Footer: React.FC = () => {
  return (
    <footer
      className="border-t py-8 px-4 sm:px-6 lg:px-8 backdrop-blur-md"
      style={{
        backgroundColor: 'var(--surface-header)',
        borderColor: 'var(--border)',
        color: 'var(--text)',
      }}
    >
      <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
        {/* Brand */}
        <div className="flex flex-col items-center md:items-start gap-1.5 text-center md:text-left">
          <Logo size="sm" />
          <p className="text-xs max-w-sm leading-relaxed text-[var(--text-muted)]">
            Git decision archeology engine reconstructing historical rationale from commits, PRs, reviews, and ADRs.
          </p>
        </div>

        {/* Guarantees */}
        <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-mono">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--emerald-border)] text-[var(--text)]">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--emerald-text)] shrink-0" aria-hidden="true" />
            <span>Verbatim Quote Verification</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--primary-border)] text-[var(--text)]">
            <GitBranch className="w-3.5 h-3.5 text-[var(--primary-text)] shrink-0" aria-hidden="true" />
            <span>Temporal Decision Lineage</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--secondary-border)] text-[var(--text)]">
            <Layers className="w-3.5 h-3.5 text-[var(--secondary-text)] shrink-0" aria-hidden="true" />
            <span>Principled Refusal Gates</span>
          </span>
        </div>

        {/* Copyright */}
        <div className="text-xs font-mono text-center md:text-right text-[var(--text-muted)]">
          <p className="text-[var(--text)] font-medium">© {CURRENT_YEAR} CodeWhy Engine</p>
          <p className="text-[11px] mt-0.5 text-[var(--text-subtle)]">
            Grounded in Character-Verified Artifacts
          </p>
        </div>
      </div>
    </footer>
  );
};
