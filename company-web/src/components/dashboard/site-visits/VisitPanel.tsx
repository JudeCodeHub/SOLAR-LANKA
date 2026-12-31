"use client";

import { ArrowLeft, CircleCheck, CircleSlash, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { SiteVisitStatusBadge } from "@/components/dashboard/SiteVisitStatusBadge";
import { ApiError } from "@/lib/api/client";
import { formatLkr } from "@/components/dashboard/quotation/quotation-draft";
import { visitActions, type CalendarVisit, type Technician, type VisitOutcome } from "@/lib/api/site-visits";
import { getAuthToken } from "@/lib/auth-client";

import { ATTENTION, brand, field, OUTCOMES, primary, secondary, visitLabel } from "./labels";
import { Picker } from "./Picker";
import { AttendeeFields, IncludeInstallation, slotOf, WhenFields, whenOf } from "./Schedule";
import { slotLabel } from "./time";
import { VisitHistory } from "./VisitHistory";

type Form = "none" | "move" | "cancel" | "outcome";

const OUTCOME_ICONS = { completed: CircleCheck, customer_unavailable: CircleSlash, follow_up_needed: RotateCcw };

export function VisitPanel({
  companyId,
  visit,
  technicians,
  onBack,
  onChanged,
  onFollowUp,
}: {
  companyId: string;
  visit: CalendarVisit;
  technicians: Technician[];
  onBack: () => void;
  onChanged: () => void;
  onFollowUp: () => void;
}) {
  // A step visit is completed by approving its photographs; a repair is closed by hand.
  const outcomes = (Object.keys(OUTCOMES) as VisitOutcome[]).filter((value) => value !== "completed" || visit.purpose === "repair");
  const [form, setForm] = useState<Form>("none");
  const [lead, setLead] = useState(visit.technicianId ?? "");
  const [helpers, setHelpers] = useState<string[]>(visit.helperIds);
  const [combined, setCombined] = useState(visit.includesInstallation);
  const [when, setWhen] = useState(() => whenOf(visit.confirmedStartsAt!, visit.confirmedEndsAt!));
  const [outcome, setOutcome] = useState<VisitOutcome>(outcomes[0]);
  const [summary, setSummary] = useState("");
  const [charge, setCharge] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [now] = useState(() => Date.now());

  const actions = visitActions(companyId, visit, getAuthToken);
  const moveSlot = slotOf(when);
  const chargeable = visit.purpose === "repair" && outcome === "completed";
  const chargeInvalid = chargeable && charge !== "" && !(Number(charge) >= 1);
  const started = !!visit.confirmedStartsAt && Date.parse(visit.confirmedStartsAt) <= now;
  const nameOf = (id: string) => technicians.find((person) => person.userId === id)?.name ?? "Former technician";

  async function run(job: () => Promise<unknown>, failure: string) {
    setBusy(true);
    setError(null);
    try {
      await job();
      setForm("none");
      setVersion((v) => v + 1);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : failure);
    } finally {
      setBusy(false);
    }
  }

  const close = (
    <button type="button" onClick={() => setForm("none")} className={secondary}>
      Back
    </button>
  );

  return (
    <div className="flex flex-col gap-4">
      <div>
        <button type="button" onClick={onBack} className="mb-2 -ml-1 flex items-center gap-1 rounded px-1 text-xs font-semibold text-gray-500 hover:text-orange-700">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          All visits
        </button>
        <div className="flex items-start gap-2">
          <h2 className="mr-auto text-base font-semibold break-words text-gray-900">{visit.customerName ?? "Customer"}</h2>
          <SiteVisitStatusBadge status={visit.status} />
        </div>
        <p className="text-sm text-gray-600">{[visit.district, visit.capacityKwp && `${Number(visit.capacityKwp)} kWp`, visitLabel(visit)].filter(Boolean).join(" · ")}</p>
        <Link href={`/dashboard/installations/${visit.installationId}`} className="text-xs font-semibold text-orange-700 underline-offset-4 hover:underline">
          View installation
        </Link>
        {visit.note && <p className="mt-2 rounded-md bg-gray-50 px-3 py-2 text-sm break-words text-gray-700">{visit.note}</p>}
      </div>

      {visit.attention.length > 0 && (
        <ul className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
          {visit.attention.map((reason) => (
            <li key={reason}>{ATTENTION[reason]}</li>
          ))}
        </ul>
      )}

      {visit.confirmedStartsAt && visit.status !== "cancelled" && (
        <dl className="grid gap-1 text-sm">
          <div>
            <dt className="text-xs text-gray-500">Time</dt>
            <dd className="font-medium text-gray-900">{slotLabel(visit.confirmedStartsAt, visit.confirmedEndsAt!)}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Attending</dt>
            {[visit.technicianId, ...visit.helperIds]
              .filter((id) => id !== null)
              .map((id) => (
                <dd key={id} className="font-medium text-gray-900">
                  {nameOf(id)}
                  {id === visit.technicianId && " (lead)"}
                </dd>
              ))}
          </div>
        </dl>
      )}

      {visit.status === "completed" && (
        <div className="text-sm">
          <p className="font-semibold text-gray-900">{visit.outcome ? OUTCOMES[visit.outcome] : "Completed"}</p>
          <p className="break-words text-gray-600">{visit.completionSummary}</p>
          {visit.charge && (
            <p className="mt-1 text-gray-900">
              Service charge: <span className="font-semibold tabular-nums">LKR {formatLkr(visit.charge)}</span>
            </p>
          )}
          {visit.outcome && visit.outcome !== "completed" && (
            <button type="button" onClick={onFollowUp} className={`${primary} mt-2`} style={brand}>
              Book follow-up
            </button>
          )}
        </div>
      )}

      {visit.status === "confirmed" && form === "none" && (
        <div className="flex flex-col gap-2">
          {started && (
            <button type="button" onClick={() => setForm("outcome")} className={primary} style={brand}>
              Record outcome
            </button>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => setForm("move")} className={`${secondary} flex-1`}>
              Edit visit
            </button>
            <button type="button" onClick={() => setForm("cancel")} className={`${secondary} flex-1`}>
              Cancel visit
            </button>
          </div>
        </div>
      )}

      {form === "move" && (
        <div className="flex flex-col gap-3">
          {visit.purpose === "delivery" && <IncludeInstallation checked={combined} onChange={setCombined} />}
          <WhenFields value={when} onChange={setWhen} />
          <AttendeeFields companyId={companyId} technicians={technicians} slot={moveSlot} excludeVisitId={visit.id} lead={lead} helpers={helpers} onLead={setLead} onHelpers={setHelpers} />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy || !moveSlot || !lead}
              onClick={() => void run(() => actions.move({ ...moveSlot!, technicianId: lead, helperIds: helpers.filter((id) => id !== lead), includesInstallation: combined }), "Could not change this visit.")}
              className={primary}
              style={brand}
            >
              Save changes
            </button>
            {close}
          </div>
        </div>
      )}

      {form === "cancel" && (
        <div className="flex flex-col gap-3">
          <p className="text-sm font-semibold text-gray-900">Cancel this visit?</p>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => void run(() => actions.cancel(), "Could not cancel this visit.")} className={primary} style={brand}>
              Cancel visit
            </button>
            {close}
          </div>
        </div>
      )}

      {form === "outcome" && (
        <div className="flex flex-col gap-3">
          <Picker
            label="Outcome"
            heading="Outcome"
            selected={[outcome]}
            onChange={([value]) => setOutcome(value as VisitOutcome)}
            options={outcomes.map((value) => ({ value, label: OUTCOMES[value], Icon: OUTCOME_ICONS[value] }))}
          />
          <label className="text-xs text-gray-500">
            Summary
            <textarea rows={3} maxLength={2000} value={summary} onChange={(e) => setSummary(e.target.value)} className={`${field} resize-none`} />
          </label>
          {chargeable && (
            <label className="text-xs text-gray-500">
              Service charge in LKR (optional)
              <input type="number" min="1" step="0.01" inputMode="decimal" value={charge} onChange={(e) => setCharge(e.target.value)} className={field} />
            </label>
          )}
          <div className="flex gap-2">
            <button type="button" disabled={busy || !summary.trim() || chargeInvalid} onClick={() => void run(() => actions.complete({ outcome, summary: summary.trim(), charge: chargeable && charge ? Number(charge) : null }), "Could not record the outcome.")} className={primary} style={brand}>
              Save outcome
            </button>
            {close}
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}

      <VisitHistory companyId={companyId} visit={visit} version={version} />
    </div>
  );
}
