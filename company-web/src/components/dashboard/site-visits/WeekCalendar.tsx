import type { CalendarVisit } from "@/lib/api/site-visits";

import { PURPOSES } from "./labels";
import { addDays, dayKey, dayLabel, FIRST_HOUR, instant, LAST_HOUR, minutesOf, timeOf } from "./time";

const HOURS = Array.from({ length: LAST_HOUR - FIRST_HOUR }, (_, i) => FIRST_HOUR + i);
/** Ten hours and the day names fill the same 42rem as the panel beside the calendar. */
const HOUR_REM = 3.95;

type Block = { key: string; startsAt: string; endsAt: string; title: string; style: string; selected: boolean; onSelect: () => void };

/** Visits at the same time sit side by side. */
function laned(blocks: Block[]) {
  const ends: number[] = [];
  const placed = [...blocks]
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
    .map((block) => {
      const free = ends.findIndex((end) => end <= Date.parse(block.startsAt));
      const lane = free === -1 ? ends.length : free;
      ends[lane] = Date.parse(block.endsAt);
      return { ...block, lane };
    });
  return { placed, lanes: Math.max(ends.length, 1) };
}

export function WeekCalendar({
  monday,
  visits,
  selected,
  slotId,
  onSelect,
  onSlot,
}: {
  monday: string;
  visits: CalendarVisit[];
  selected: CalendarVisit | null;
  slotId: string;
  onSelect: (id: string) => void;
  onSlot: (id: string) => void;
}) {
  const booked: Block[] = visits
    .filter((visit) => visit.confirmedStartsAt && (visit.status === "confirmed" || visit.status === "completed"))
    .map((visit) => ({
      key: visit.id,
      startsAt: visit.confirmedStartsAt!,
      endsAt: visit.confirmedEndsAt!,
      title: visit.customerName ?? "Customer",
      style: `${PURPOSES[visit.purpose].block} ${visit.status === "completed" ? "opacity-60" : ""}`,
      selected: visit.id === selected?.id,
      onSelect: () => onSelect(visit.id),
    }));

  /** The times offered for the request being looked at. */
  const offered: Block[] =
    selected && (selected.status === "requested" || selected.status === "alternatives_offered")
      ? selected.slots
          .filter((slot) => slot.kind === (selected.status === "requested" ? "preferred" : "proposed"))
          .map((slot) => ({
            key: slot.id,
            startsAt: slot.startsAt,
            endsAt: slot.endsAt,
            title: selected.status === "requested" ? "Preferred time" : "Proposed time",
            style: `border-dashed border-orange-500 text-orange-800 ${slot.id === slotId ? "bg-orange-100" : "bg-white"}`,
            selected: slot.id === slotId,
            onSelect: () => onSlot(slot.id),
          }))
      : [];

  const today = dayKey(new Date());
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));

  return (
    <div className="overflow-x-auto rounded-xl lg:h-[42rem] border border-gray-200 bg-white shadow-sm" data-no-scrollbar>
      <div className="grid min-w-[48rem] grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]">
        <div className="border-b border-gray-200" />
        {days.map((day) => (
          <p key={day} className={`border-b border-l border-gray-200 py-2 text-center text-xs font-semibold ${day === today ? "text-orange-700" : "text-gray-600"}`}>
            {dayLabel(instant(day, "12:00"))}
          </p>
        ))}

        <div aria-hidden>
          {HOURS.map((hour) => (
            <p key={hour} className="pt-1 pr-2 text-right text-[11px] text-gray-400 tabular-nums" style={{ height: `${HOUR_REM}rem` }}>
              {String(hour).padStart(2, "0")}:00
            </p>
          ))}
        </div>
        {days.map((day) => {
          const { placed, lanes } = laned([...booked, ...offered].filter((block) => dayKey(block.startsAt) === day));
          return (
            <div key={day} className={`relative border-l border-gray-200 ${day === today ? "bg-orange-50/30" : ""}`} style={{ height: `${HOURS.length * HOUR_REM}rem` }}>
              {HOURS.map((hour, i) => (
                <div key={hour} aria-hidden className="absolute inset-x-0 border-t border-gray-100" style={{ top: `${i * HOUR_REM}rem` }} />
              ))}
              {placed.map((block) => {
                // Older visits may fall outside today's working hours; keep them on the grid.
                const start = Math.max(minutesOf(block.startsAt) - FIRST_HOUR * 60, 0);
                const length = Math.min((Date.parse(block.endsAt) - Date.parse(block.startsAt)) / 60_000, HOURS.length * 60 - start);
                return (
                  <button
                    key={block.key}
                    type="button"
                    onClick={block.onSelect}
                    aria-label={`${block.title}, ${dayLabel(block.startsAt)}, ${timeOf(block.startsAt)} to ${timeOf(block.endsAt)}`}
                    className={`absolute flex flex-col overflow-hidden rounded-md border px-1.5 py-1 text-left text-xs ${block.style} ${block.selected ? "ring-2 ring-orange-400" : ""} focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:outline-none`}
                    style={{
                      top: `${(start / 60) * HOUR_REM}rem`,
                      height: `${Math.max(length / 60, 0.5) * HOUR_REM}rem`,
                      left: `calc(${(block.lane / lanes) * 100}% + 2px)`,
                      width: `calc(${100 / lanes}% - 4px)`,
                    }}
                  >
                    <span className="block truncate font-semibold">{block.title}</span>
                    <span className="block truncate tabular-nums">{timeOf(block.startsAt)}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
