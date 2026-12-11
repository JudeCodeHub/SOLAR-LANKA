/** Ported from the FastAPI backend's `app/core/quotation_states.py`. */
export enum QuotationState {
  DRAFT = 'draft',
  SENT = 'sent',
  REVISED = 'revised',
  ACCEPTED = 'accepted',
  DECLINED = 'declined',
  EXPIRED = 'expired',
  WITHDRAWN = 'withdrawn',
}

/** Check state eligibility; caller must separately verify company ownership. */
export function canStartRevision(params: {
  current: QuotationState;
  validUntil: Date;
  now: Date;
  requestActive: boolean;
  deliveryActive: boolean;
  draftExists: boolean;
}): boolean {
  return (
    params.current === QuotationState.SENT &&
    params.now.getTime() < params.validUntil.getTime() &&
    params.requestActive &&
    params.deliveryActive &&
    !params.draftExists
  );
}
