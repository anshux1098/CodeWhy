export type DecisionLifecycleState =
  | 'ACTIVE'
  | 'SUPERSEDED'
  | 'REJECTED'
  | 'REVERTED'
  | 'UNRESOLVED';

export interface DecisionStatusMeta {
  state: DecisionLifecycleState;
  label: string;
  badgeClass: string;
  cardClass: string;
  dotClass: string;
  colorVar: string;
}

const STATUS_MAP: Record<DecisionLifecycleState, DecisionStatusMeta> = {
  ACTIVE: {
    state: 'ACTIVE',
    label: 'Active',
    badgeClass: 'status-badge-active',
    cardClass: 'status-card-active',
    dotClass: 'status-dot-active',
    colorVar: 'var(--emerald)',
  },
  SUPERSEDED: {
    state: 'SUPERSEDED',
    label: 'Superseded',
    badgeClass: 'status-badge-superseded',
    cardClass: 'status-card-superseded',
    dotClass: 'status-dot-superseded',
    colorVar: 'var(--slate)',
  },
  REJECTED: {
    state: 'REJECTED',
    label: 'Rejected',
    badgeClass: 'status-badge-rejected',
    cardClass: 'status-card-rejected',
    dotClass: 'status-dot-rejected',
    colorVar: 'var(--rose)',
  },
  REVERTED: {
    state: 'REVERTED',
    label: 'Reverted',
    badgeClass: 'status-badge-rejected',
    cardClass: 'status-card-rejected',
    dotClass: 'status-dot-rejected',
    colorVar: 'var(--rose)',
  },
  UNRESOLVED: {
    state: 'UNRESOLVED',
    label: 'Unresolved',
    badgeClass: 'status-badge-unresolved',
    cardClass: 'status-card-unresolved',
    dotClass: 'status-dot-unresolved',
    colorVar: 'var(--amber)',
  },
};

export function getDecisionStatusMeta(rawState?: string | null): DecisionStatusMeta {
  const key = String(rawState || 'ACTIVE').toUpperCase() as DecisionLifecycleState;
  return STATUS_MAP[key] ?? STATUS_MAP.UNRESOLVED;
}
