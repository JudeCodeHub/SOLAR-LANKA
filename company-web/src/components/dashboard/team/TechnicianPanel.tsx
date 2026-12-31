"use client";

import { MessageSquare, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { useConfirm } from "@/components/dashboard/ConfirmDialog";
import { brand, field, primary, visitLabel } from "@/components/dashboard/site-visits/labels";
import { dayKey, slotLabel } from "@/components/dashboard/site-visits/time";
import { ApiError } from "@/lib/api/client";
import { addLeave, removeLeave } from "@/lib/api/site-visits";
import { removeTechnician, type TeamLeave, type Technician } from "@/lib/api/team";
import { getAuthToken } from "@/lib/auth-client";

import { leaveDay, localMobile } from "./format";
import { Popup } from "./Popup";

const heading = "text-sm font-semibold text-gray-900";

export function TechnicianPanel({ companyId, person, onChanged, onClose }: { companyId: string; person: Technician; onChanged: () => Promise<void>; onClose: () => void }) {
  const confirm = useConfirm();
  const [startsOn, setStartsOn] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [today] = useState(() => dayKey(Date.now()));

  async function run(action: () => Promise<unknown>, failure: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await onChanged();
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : failure);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const saved = await run(() => addLeave(companyId, { technicianId: person.userId, startsOn, endsOn }, getAuthToken()), "The leave could not be saved.");
    if (saved) {
      setStartsOn("");
      setEndsOn("");
    }
  }

  async function deleteLeave(leave: TeamLeave) {
    const approved = await confirm({ title: "Remove leave?", message: `${leaveDay(leave.startsOn)} to ${leaveDay(leave.endsOn)}.`, action: "Remove" });
    if (approved) await run(() => removeLeave(companyId, leave.id, getAuthToken()), "The leave could not be removed.");
  }

  async function removeAccess() {
    const approved = await confirm({
      title: `Remove ${person.name}?`,
      message: "Access to company jobs will end. Booked visits will move to Needs attention.",
      action: "Remove access",
    });
    if (!approved) return;
    const removed = await run(() => removeTechnician(companyId, person.userId, getAuthToken()), "Access could not be removed.");
    if (removed) {
      toast.success("Access removed");
      onClose();
    }
  }

  return (
    <Popup
      title={person.name}
      subtitle={person.mobile ? localMobile(person.mobile) : undefined}
      onClose={onClose}
      actions={
        <Link href={`/dashboard/messages?person=${person.userId}`} aria-label={`Message ${person.name}`} title="Message" className="rounded-md p-1.5 text-gray-500 hover:bg-orange-50 hover:text-orange-700">
          <MessageSquare className="h-5 w-5" aria-hidden />
        </Link>
      }
    >
      <section className="px-5 py-4">
        <h3 className={heading}>Upcoming visits</h3>
        {person.visits.length === 0 ? (
          <p className="mt-2 text-sm text-gray-500">No visits booked</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {person.visits.map((visit) => (
              <li key={visit.id} className="rounded-lg border border-gray-200 px-3 py-2 text-sm">
                <p className="font-semibold break-words text-gray-900">{visit.customerName}</p>
                <p className="text-gray-600">{[visitLabel(visit), visit.lead ? "Lead" : "Helper", visit.district].filter(Boolean).join(" · ")}</p>
                <p className="text-gray-600">{slotLabel(visit.startsAt, visit.endsAt)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="border-t border-gray-200 px-5 py-4">
        <h3 className={heading}>Leave</h3>
        {person.leave.length > 0 && (
          <ul className="mt-1 divide-y divide-gray-100">
            {person.leave.map((leave) => (
              <li key={leave.id} className="flex items-center justify-between gap-3 py-1.5 text-sm text-gray-700">
                <span>
                  {leaveDay(leave.startsOn)} to {leaveDay(leave.endsOn)}
                </span>
                <button type="button" disabled={busy} onClick={() => void deleteLeave(leave)} aria-label={`Remove leave from ${leaveDay(leave.startsOn)}`} className="rounded-md p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={(e) => void submit(e)} className="mt-2 grid grid-cols-2 gap-2">
          <label className="text-xs text-gray-500">
            From
            <input type="date" required min={today} value={startsOn} onChange={(e) => setStartsOn(e.target.value)} className={field} />
          </label>
          <label className="text-xs text-gray-500">
            To
            <input type="date" required min={startsOn || today} value={endsOn} onChange={(e) => setEndsOn(e.target.value)} className={field} />
          </label>
          <button type="submit" disabled={busy} className={`${primary} col-span-2`} style={brand}>
            Add leave
          </button>
        </form>
      </section>

      {error && (
        <p role="alert" className="px-5 pb-3 text-sm text-red-600">
          {error}
        </p>
      )}

      <div className="flex justify-end border-t border-gray-200 px-5 py-3">
        <button type="button" disabled={busy} onClick={() => void removeAccess()} className="rounded-md border border-red-200 px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40">
          Remove access
        </button>
      </div>
    </Popup>
  );
}
