import { localDay } from './site-visit-attention.js';

/** Which installation step each kind of visit belongs to. */
export const PURPOSE_STEP = {
  survey: 'site_survey',
  delivery: 'equipment_delivery',
  installation: 'installation_work',
  inspection: 'inspection_and_testing',
  commissioning: 'commissioning',
  handover: 'customer_handover',
} as const;

export type StepPurpose = keyof typeof PURPOSE_STEP;
export type VisitPurpose = StepPurpose | 'repair';

/** System design and permits are office work, so they have no visit. */
export function purposeFor(stepKind: string): StepPurpose | null {
  const found = Object.entries(PURPOSE_STEP).find(
    ([, step]) => step === stepKind,
  );
  return (found?.[0] as StepPurpose | undefined) ?? null;
}

/** A delivery visit may also carry the installation work. */
export function servesStep(
  visit: { purpose: string; includesInstallation: boolean },
  stepKind: string,
): boolean {
  return (
    PURPOSE_STEP[visit.purpose as StepPurpose] === stepKind ||
    (visit.includesInstallation && stepKind === 'installation_work')
  );
}

/** Photographs are sent from the day of the visit, not before. */
export function canSendFrom(
  visit: {
    purpose: string;
    includesInstallation: boolean;
    timezone: string;
    confirmedStartsAt: string | null;
  },
  stepKind: string,
): boolean {
  return (
    servesStep(visit, stepKind) &&
    visit.confirmedStartsAt !== null &&
    localDay(visit.confirmedStartsAt, visit.timezone) <=
      localDay(Date.now(), visit.timezone)
  );
}
