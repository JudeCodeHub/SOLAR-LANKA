/** What the company office is told by email, beyond an accepted quotation. */
export const OFFICE_EVENTS = {
  'request.submitted': {
    title: 'New quotation request',
    body: 'A customer has asked you for a quotation.',
    target: 'request',
  },
  'message.received': {
    title: 'New message',
    body: 'You have a new message.',
    target: 'conversation',
  },
  'installation.submitted': {
    title: 'Work sent for review',
    body: 'A technician has sent photographs of a step for your review.',
    target: 'installation',
  },
  'site_visit.completed': {
    title: 'Site visit report received',
    body: 'A technician has reported on a site visit.',
    target: 'site_visit',
  },
} as const;

export type OfficeEvent = keyof typeof OFFICE_EVENTS;

/** Every kind a person can switch off for themselves. */
export const EMAIL_KINDS = [
  'request.submitted',
  'quotation.accepted',
  'message.received',
  'installation.submitted',
  'site_visit.completed',
] as const;
