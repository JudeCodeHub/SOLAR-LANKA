import { QuotationState } from './quotation-states.js';

/** Ported from the FastAPI backend's `app/core/quotation_acceptance.py`. */
export enum AcceptanceFailure {
  NOT_FOUND = 'not_found',
  REQUEST_INACTIVE = 'request_inactive',
  RECIPIENT_INACTIVE = 'recipient_inactive',
  WINNER_EXISTS = 'winner_exists',
  REVISION_INELIGIBLE = 'revision_ineligible',
}

export interface AcceptanceFacts {
  requestOwned: boolean;
  revisionBelongsToRequest: boolean;
  requestStatus: string;
  deliveryStatus: string;
  revisionStatus: QuotationState;
  revisionIsCurrentSent: boolean;
  sentAt: Date | null;
  validUntil: Date | null;
  now: Date;
  winnerExists: boolean;
}

/** Return a failure code, or null only when this exact revision is eligible. */
export function acceptanceFailure(
  facts: AcceptanceFacts,
): AcceptanceFailure | null {
  if (!facts.requestOwned || !facts.revisionBelongsToRequest) {
    return AcceptanceFailure.NOT_FOUND;
  }
  if (facts.requestStatus !== 'submitted')
    return AcceptanceFailure.REQUEST_INACTIVE;
  if (!['submitted', 'viewed', 'responding'].includes(facts.deliveryStatus)) {
    return AcceptanceFailure.RECIPIENT_INACTIVE;
  }
  if (facts.winnerExists) return AcceptanceFailure.WINNER_EXISTS;
  if (
    facts.revisionStatus !== QuotationState.SENT ||
    !facts.revisionIsCurrentSent ||
    facts.sentAt === null ||
    facts.validUntil === null
  ) {
    return AcceptanceFailure.REVISION_INELIGIBLE;
  }
  if (!(
    facts.sentAt.getTime() <= facts.now.getTime() &&
    facts.now.getTime() < facts.validUntil.getTime()
  )) {
    return AcceptanceFailure.REVISION_INELIGIBLE;
  }
  return null;
}
