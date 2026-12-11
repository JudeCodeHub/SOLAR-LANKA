/** Ported from the FastAPI backend's `app/core/site_visit_states.py`. */
export type SiteVisitStatus =
  | 'requested'
  | 'alternatives_offered'
  | 'confirmed'
  | 'cancelled'
  | 'completed';

export type SiteVisitAction =
  'confirm' | 'propose' | 'accept' | 'cancel' | 'reschedule';

const ALLOWED: Record<SiteVisitAction, ReadonlySet<SiteVisitStatus>> = {
  // Company staff: confirm one of the customer's slots, or offer other slots.
  confirm: new Set(['requested']),
  propose: new Set(['requested', 'confirmed']),
  // Customer: take one of the company's proposed slots, or ask again with new slots.
  accept: new Set(['alternatives_offered']),
  reschedule: new Set(['requested', 'alternatives_offered', 'confirmed']),
  // Either side, until the visit has been done.
  cancel: new Set(['requested', 'alternatives_offered', 'confirmed']),
};

export function can(action: SiteVisitAction, status: string): boolean {
  return ALLOWED[action].has(status as SiteVisitStatus);
}
