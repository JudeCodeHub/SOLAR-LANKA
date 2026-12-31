/** Ported from the FastAPI backend's `app/core/site_visit_rules.py`. */
export const DEFAULT_TIMEZONE = 'Asia/Colombo';
export const MAX_SLOTS = 3;

const MIN_NOTICE_MS = 24 * 3600_000;
const MAX_AHEAD_MS = 90 * 24 * 3600_000;
const MIN_LENGTH_MS = 30 * 60_000;
const MAX_LENGTH_MS = 8 * 3600_000;
// Visits happen in working hours in the visit's own time zone.
const EARLIEST_SECONDS = 8 * 3600;
const LATEST_SECONDS = 18 * 3600;

const OFFSET_SUFFIX = /(?:Z|[+-]\d{2}:?\d{2})$/;

export class SlotError extends Error {}

export interface SlotInput {
  startsAt: string;
  endsAt: string;
}

export interface Slot {
  startsAt: Date;
  endsAt: Date;
}

export function loadZone(name: string): void {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name });
  } catch {
    throw new SlotError(
      'Unknown time zone. Use an IANA name such as Asia/Colombo.',
    );
  }
}

function localParts(
  date: Date,
  zone: string,
): { date: string; secondsOfDay: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    secondsOfDay:
      Number(parts.hour) * 3600 +
      Number(parts.minute) * 60 +
      Number(parts.second),
  };
}

/** Return the slots in UTC, or raise SlotError naming the first rule they break. */
export function validateSlots(
  slots: SlotInput[],
  zoneName: string,
  now: Date,
  /** The office may book at short notice; a customer's request may not. */
  noticeMs: number = MIN_NOTICE_MS,
): Slot[] {
  loadZone(zoneName);
  if (slots.length < 1 || slots.length > MAX_SLOTS) {
    throw new SlotError(`Give between 1 and ${MAX_SLOTS} preferred slots.`);
  }
  const cleaned: Slot[] = [];
  slots.forEach((slot, index) => {
    const number = index + 1;
    for (const [label, raw] of [
      ['starts_at', slot.startsAt],
      ['ends_at', slot.endsAt],
    ] as const) {
      if (!OFFSET_SUFFIX.test(raw.trim())) {
        throw new SlotError(
          `Slot ${number}: ${label} must include a UTC offset.`,
        );
      }
    }
    const start = new Date(slot.startsAt);
    const end = new Date(slot.endsAt);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new SlotError(`Slot ${number}: it must be a valid date and time.`);
    }
    if (end.getTime() <= start.getTime()) {
      throw new SlotError(`Slot ${number}: it must end after it starts.`);
    }
    const length = end.getTime() - start.getTime();
    if (length < MIN_LENGTH_MS || length > MAX_LENGTH_MS) {
      throw new SlotError(
        `Slot ${number}: it must last between 30 minutes and 8 hours.`,
      );
    }
    if (start.getTime() < now.getTime() + noticeMs) {
      throw new SlotError(
        noticeMs > 0
          ? `Slot ${number}: it must start at least 24 hours from now.`
          : 'The visit must start in the future.',
      );
    }
    if (start.getTime() > now.getTime() + MAX_AHEAD_MS) {
      throw new SlotError(`Slot ${number}: it must start within 90 days.`);
    }
    const localStart = localParts(start, zoneName);
    const localEnd = localParts(end, zoneName);
    if (
      localStart.date !== localEnd.date ||
      localStart.secondsOfDay < EARLIEST_SECONDS ||
      localEnd.secondsOfDay > LATEST_SECONDS
    ) {
      throw new SlotError(
        `Slot ${number}: it must fall on one day between 08:00 and 18:00 in ${zoneName}.`,
      );
    }
    cleaned.push({ startsAt: start, endsAt: end });
  });
  const ordered = [...cleaned].sort(
    (a, b) => a.startsAt.getTime() - b.startsAt.getTime(),
  );
  for (let i = 0; i < ordered.length - 1; i++) {
    if (ordered[i + 1]!.startsAt.getTime() < ordered[i]!.endsAt.getTime()) {
      throw new SlotError('Preferred slots must not overlap each other.');
    }
  }
  return cleaned;
}
