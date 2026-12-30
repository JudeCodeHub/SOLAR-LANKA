"use client";

import { LifeBuoy, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { ApiError } from "@/lib/api/client";
import { listCompanyTechnicians, type Technician } from "@/lib/api/site-visits";
import {
  assignSupportTechnician,
  changeSupportStatus,
  getSupportPhoto,
  listSupportAssignments,
  listSupportCases,
  listSupportUpdates,
  postSupportMessage,
  unassignSupportTechnician,
  type SupportCase,
  type SupportStatus,
  type SupportUpdate,
} from "@/lib/api/support";
import { getAuthToken } from "@/lib/auth-client";

const STATUS_STYLES: Record<SupportStatus, { label: string; className: string }> = {
  open: { label: "Open", className: "bg-amber-100 text-amber-700" },
  in_progress: { label: "In progress", className: "bg-blue-50 text-blue-700" },
  resolved: { label: "Resolved", className: "bg-green-50 text-green-700" },
  closed: { label: "Closed", className: "bg-gray-100 text-gray-600" },
};

// Mirrors the staff moves in the backend's support-states.ts.
const STAFF_MOVES: Record<SupportStatus, { to: SupportStatus; label: string }[]> = {
  open: [
    { to: "in_progress", label: "Begin work" },
    { to: "closed", label: "Close without resolving" },
  ],
  in_progress: [
    { to: "resolved", label: "Mark resolved" },
    { to: "closed", label: "Close without resolving" },
  ],
  resolved: [
    { to: "in_progress", label: "Reopen" },
    { to: "closed", label: "Close" },
  ],
  closed: [],
};

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function technicianName(technicians: Technician[], id: string | null) {
  const found = technicians.find((t) => t.userId === id);
  return found?.name ?? found?.email ?? "a technician";
}

function describeUpdate(update: SupportUpdate, technicians: Technician[]) {
  if (update.kind === "status" && update.toStatus) {
    return `Status changed to ${STATUS_STYLES[update.toStatus].label.toLowerCase()}`;
  }
  if (update.kind === "assigned") return `Assigned ${technicianName(technicians, update.subjectId)}`;
  if (update.kind === "unassigned") return `Unassigned ${technicianName(technicians, update.subjectId)}`;
  if (update.actorRole === "customer") return "Customer";
  if (update.actorRole === "technician") return "Technician";
  return "Your company";
}

function CaseDetail({
  companyId,
  supportCase,
  technicians,
  onChanged,
}: {
  companyId: string;
  supportCase: SupportCase;
  technicians: Technician[];
  onChanged: () => void;
}) {
  const [updates, setUpdates] = useState<SupportUpdate[] | null>(null);
  const [assigned, setAssigned] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [shared, setShared] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [nextUpdates, nextAssigned] = await Promise.all([
          listSupportUpdates(companyId, supportCase.id, getAuthToken()),
          listSupportAssignments(companyId, supportCase.id, getAuthToken()),
        ]);
        if (!cancelled) {
          setUpdates(nextUpdates);
          setAssigned(nextAssigned);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load this case.");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [companyId, supportCase.id, reloadKey]);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    setBusy(true);
    try {
      await action();
      setReloadKey((k) => k + 1);
      onChanged();
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The request could not be completed. Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function changeStatus(to: SupportStatus) {
    const needsReason = to === "closed" && supportCase.status !== "resolved";
    const reason = message.trim() || null;
    if (needsReason && !reason) {
      setError("Enter a reason in the message field before closing the case.");
      return;
    }
    void run(() => changeSupportStatus(companyId, supportCase.id, { to, body: reason }, getAuthToken())).then(
      (ok) => ok && setMessage(""),
    );
  }

  async function downloadPhoto(assetId: string) {
    setError(null);
    try {
      const blob = await getSupportPhoto(companyId, supportCase.id, assetId, getAuthToken());
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `support-photo.${blob.type.split("/")[1] ?? "jpg"}`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Could not download that photo.");
    }
  }

  const closed = supportCase.status === "closed";
  const unassigned = technicians.filter((t) => !assigned.includes(t.userId));

  return (
    <div className="mt-4 flex flex-col gap-4 border-t border-gray-100 pt-4">
      {supportCase.attachments.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {supportCase.attachments.map((attachment, index) => (
            <button
              key={attachment.assetId}
              type="button"
              onClick={() => downloadPhoto(attachment.assetId)}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
            >
              Download photo {index + 1}
            </button>
          ))}
        </div>
      )}

      <div>
        <p className="text-xs font-medium text-gray-600">Technicians</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {assigned.map((id) => (
            <span key={id} className="inline-flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1 text-sm">
              {technicianName(technicians, id)}
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => unassignSupportTechnician(companyId, supportCase.id, id, getAuthToken()))}
                className="text-xs text-gray-400 hover:text-red-500"
              >
                Remove
              </button>
            </span>
          ))}
          {!closed && unassigned.length > 0 && (
            <select
              value=""
              disabled={busy}
              aria-label="Assign a technician"
              onChange={(e) => {
                const userId = e.target.value;
                void run(() => assignSupportTechnician(companyId, supportCase.id, userId, getAuthToken()));
              }}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
            >
              <option value="" disabled>
                Assign a technician
              </option>
              {unassigned.map((t) => (
                <option key={t.userId} value={t.userId}>
                  {t.name ?? t.email ?? t.userId.slice(0, 8)}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-gray-600">Activity</p>
        {updates === null && !error && <p className="text-sm text-gray-500">Loading...</p>}
        {updates?.length === 0 && <p className="text-sm text-gray-500">No activity recorded.</p>}
        {updates?.map((update) => (
          <div
            key={update.id}
            className={`rounded-xl px-3 py-2 ${update.shared ? "bg-gray-50" : "border border-dashed border-amber-300 bg-amber-50"}`}
          >
            <p className="text-xs text-gray-500">
              <span className="font-medium text-gray-700">{describeUpdate(update, technicians)}</span>
              {" · "}
              {formatDateTime(update.createdAt)}
              {!update.shared && " · Not visible to customer"}
            </p>
            {update.body && <p className="mt-1 whitespace-pre-wrap text-sm text-gray-800">{update.body}</p>}
          </div>
        ))}
      </div>

      {!closed && (
        <div className="flex flex-col gap-2">
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={2000}
            rows={3}
            placeholder="Enter a message or a reason for a status change"
            aria-label="Message"
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-sm text-gray-600">
              <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />
              Visible to customer
            </label>
            <button
              type="button"
              disabled={busy || !message.trim()}
              onClick={() =>
                void run(() =>
                  postSupportMessage(companyId, supportCase.id, { body: message.trim(), shared }, getAuthToken()),
                ).then((ok) => ok && setMessage(""))
              }
              className="rounded-lg px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
              style={{ backgroundColor: "var(--brand-orange)" }}
            >
              Send message
            </button>
          </div>
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}

      {!closed && (
        <div className="flex flex-wrap gap-2">
          {STAFF_MOVES[supportCase.status].map((move) => (
            <button
              key={move.to}
              type="button"
              disabled={busy}
              onClick={() => changeStatus(move.to)}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm disabled:opacity-60"
            >
              {move.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SupportPage() {
  const { company } = useDashboard();
  const [cases, setCases] = useState<SupportCase[] | null>(null);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    async function load() {
      setError(null);
      try {
        const [nextCases, techs] = await Promise.all([
          listSupportCases(company!.id, getAuthToken()),
          listCompanyTechnicians(company!.id, getAuthToken()),
        ]);
        if (!cancelled) {
          setCases(nextCases);
          setTechnicians(techs);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load support cases.");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [company, reloadKey]);

  if (!company || cases === null) {
    if (error) return <p className="text-sm text-red-600">{error}</p>;
    return <p className="text-sm text-gray-500">Loading...</p>;
  }

  if (cases.length === 0) {
    return (
      <div className="flex min-h-[28rem] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-amber-200 bg-white/60 px-6 py-16 text-center">
        <div
          className="flex h-14 w-14 items-center justify-center rounded-full"
          style={{ backgroundColor: "color-mix(in srgb, var(--brand-orange) 15%, white)" }}
        >
          <LifeBuoy className="h-7 w-7" style={{ color: "var(--brand-orange)" }} />
        </div>
        <div>
          <h1 className="mb-1.5 text-xl font-semibold text-gray-900">No support cases</h1>
          <p className="mx-auto max-w-md text-sm text-gray-600">
            Customer-reported installation faults are listed here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold text-gray-900">Support cases</h1>
      <div className="flex flex-col gap-3">
        {cases.map((item) => {
          const status = STATUS_STYLES[item.status];
          const open = openId === item.id;
          return (
            <div key={item.id} className="rounded-2xl border border-white bg-white/90 p-5 shadow-sm">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenId(open ? null : item.id)}
                className="flex w-full items-start justify-between gap-4 text-left"
              >
                <div>
                  <p className="text-sm font-semibold text-gray-900">{item.symptom}</p>
                  <p className="mt-1 text-xs text-gray-500">
                    {item.equipment ? `${item.equipment.brand} ${item.equipment.model}` : "No equipment specified"}
                    {item.observedCode && ` · Code ${item.observedCode}`}
                    {" · "}
                    Reported {formatDateTime(item.createdAt)}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${status.className}`}>
                  {status.label}
                </span>
              </button>
              {item.unsafeNow && (
                <p className="mt-3 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
                  <TriangleAlert className="h-4 w-4 shrink-0" />
                  Immediate safety risk reported.
                </p>
              )}
              {open && (
                <CaseDetail
                  companyId={company.id}
                  supportCase={item}
                  technicians={technicians}
                  onChanged={() => setReloadKey((k) => k + 1)}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
