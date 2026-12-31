"use client";

import { useEffect, useState } from "react";

import { visitActions, type CalendarVisit, type VisitWork } from "@/lib/api/site-visits";
import { getAuthToken } from "@/lib/auth-client";

import { ACTIONS } from "./labels";
import { dayLabel, timeOf } from "./time";

/** Already shown by the visit's time, people, status and outcome. */
const SHOWN = new Set(["requested", "booked", "confirmed", "completed"]);

/** How the visit began, then only what was changed since. */
export function VisitHistory({ companyId, visit, version }: { companyId: string; visit: CalendarVisit; version: number }) {
  const [events, setEvents] = useState<VisitWork["history"]>([]);
  const [failed, setFailed] = useState(false);
  const { id, installationId } = visit;

  useEffect(() => {
    let cancelled = false;
    visitActions(companyId, { id, installationId }, getAuthToken)
      .work()
      .then((result) => {
        if (cancelled) return;
        setEvents(result.history);
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [companyId, id, installationId, version]);

  if (failed) return <p className="text-sm text-red-600">Could not load the history.</p>;
  const first = events.find((event) => event.action === "requested" || event.action === "booked");
  const changes = events.filter((event) => !SHOWN.has(event.action));
  if (events.length === 0) return null;

  return (
    <div className="flex flex-col gap-3 border-t border-gray-100 pt-3">
      {first && (
        <p className="text-xs text-gray-500">
          {first.action === "booked" ? "Booked by office" : "Requested by customer"} on {dayLabel(first.createdAt)}
        </p>
      )}
      {changes.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold text-gray-900">Changes</h3>
          <ul className="mt-2 flex flex-col gap-2">
            {changes.map((event) => (
              <li key={event.createdAt} className="text-sm">
                <p className="flex items-baseline gap-2">
                  <span className="font-medium text-gray-900">{ACTIONS[event.action] ?? event.action}</span>
                  <span className="text-xs text-gray-500">
                    {dayLabel(event.createdAt)}, {timeOf(event.createdAt)}
                  </span>
                </p>
                {event.reason && <p className="break-words text-gray-600">{event.reason}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
