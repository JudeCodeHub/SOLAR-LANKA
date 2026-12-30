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
