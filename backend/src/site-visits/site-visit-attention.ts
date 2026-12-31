/** Why a visit needs the office. Worked out from the visit, so nothing goes stale. */
export type Attention = 'on_leave' | 'removed' | 'outcome_due';

export type AttentionInput = {
  status: string;
  timezone: string;
  technicianId: string | null;
  helperIds: string[];
  confirmedStartsAt: string | null;
  confirmedEndsAt: string | null;
};

export type Leave = { technicianId: string; startsOn: string; endsOn: string };

/** The calendar date, as YYYY-MM-DD, that a moment falls on where the visit is. */
export function localDay(at: string | number | Date, timeZone: string): string {
  return new Date(at).toLocaleDateString('en-CA', { timeZone });
}

export function onLeave(
  leave: Leave[],
  technicianId: string,
  day: string,
): boolean {
  return leave.some(
    (l) =>
      l.technicianId === technicianId && l.startsOn <= day && day <= l.endsOn,
  );
}

export function attentionFor(
  visit: AttentionInput,
  leave: Leave[],
  now: number,
  removed: string[] = [],
): Attention[] {
  if (visit.status !== 'confirmed' || !visit.confirmedStartsAt) return [];
  const found: Attention[] = [];
  const day = localDay(visit.confirmedStartsAt, visit.timezone);
  const crew = [visit.technicianId, ...visit.helperIds];
  if (crew.some((id) => id && onLeave(leave, id, day))) found.push('on_leave');
  if (crew.some((id) => id && removed.includes(id))) found.push('removed');
  const ended = localDay(visit.confirmedEndsAt!, visit.timezone);
  if (ended < localDay(now, visit.timezone)) found.push('outcome_due');
  return found;
}
