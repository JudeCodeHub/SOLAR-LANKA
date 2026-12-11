/** Ported from the FastAPI backend's `app/core/support_states.py`. */
export type SupportRole = 'customer' | 'staff';
export type SupportStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

// (from, to) pairs each side may take. A closed case never moves again.
const MOVES: Record<SupportRole, ReadonlySet<string>> = {
  staff: new Set([
    'open->in_progress',
    'in_progress->resolved',
    'resolved->in_progress',
    'open->closed',
    'in_progress->closed',
    'resolved->closed',
  ]),
  customer: new Set([
    'open->closed',
    'in_progress->closed',
    'resolved->closed',
    // the customer says it is not fixed
    'resolved->open',
  ]),
};

// Closing without a resolution must say why, so nobody is left wondering.
const NEEDS_REASON: ReadonlySet<string> = new Set([
  'open->closed',
  'in_progress->closed',
]);

export function canMove(
  role: SupportRole,
  current: string,
  target: string,
): boolean {
  return MOVES[role].has(`${current}->${target}`);
}

export function needsReason(
  role: SupportRole,
  current: string,
  target: string,
): boolean {
  return role === 'staff' && NEEDS_REASON.has(`${current}->${target}`);
}
