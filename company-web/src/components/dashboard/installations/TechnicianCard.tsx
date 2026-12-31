"use client";

import { ChevronDown, HardHat, UserPlus, X } from "lucide-react";
import { useEffect, useState } from "react";

import { useConfirm } from "@/components/dashboard/ConfirmDialog";
import { ApiError } from "@/lib/api/client";
import { assignTechnician, listAssignments, listTechnicians, makeSupervisor, unassignTechnician, type Technician } from "@/lib/api/installations";
import { getAuthToken } from "@/lib/auth-client";

const nameOf = (technician: Technician | undefined) => technician?.name ?? technician?.email ?? "Former technician";

export function TechnicianCard({
  companyId,
  installationId,
  onSupervisor,
}: {
  companyId: string;
  installationId: string;
  /** Reports the supervisor's name, or null when there is none. */
  onSupervisor: (name: string | null) => void;
}) {
  const confirm = useConfirm();
  const [team, setTeam] = useState<Technician[]>([]);
  const [crew, setCrew] = useState<{ userId: string; isSupervisor: boolean }[] | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listTechnicians(companyId, getAuthToken()), listAssignments(companyId, installationId, getAuthToken())])
      .then(([people, rows]) => {
        if (cancelled) return;
        setTeam(people);
        setCrew(rows.map((row) => ({ userId: row.technicianId, isSupervisor: row.isSupervisor })));
        const supervisor = rows.find((row) => row.isSupervisor);
        onSupervisor(supervisor ? nameOf(people.find((person) => person.userId === supervisor.technicianId)) : null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load technicians.");
      });
    return () => {
      cancelled = true;
    };
  }, [companyId, installationId, reloadKey, onSupervisor]);

  async function change(work: () => Promise<unknown>, failure: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : failure);
    } finally {
      setReloadKey((k) => k + 1);
      setBusy(false);
    }
  }

  async function remove(userId: string, name: string) {
    const approved = await confirm({ title: "Remove technician?", message: `${name} will no longer be assigned to this installation.`, action: "Remove" });
    if (approved) await change(() => unassignTechnician(companyId, installationId, userId, getAuthToken()), "Could not remove this technician.");
  }

  const available = team.filter((person) => !crew?.some((member) => member.userId === person.userId));
  const personOf = (userId: string) => team.find((person) => person.userId === userId);
  // The supervisor is listed first.
  const members = [...(crew ?? [])].sort((a, b) => Number(b.isSupervisor) - Number(a.isSupervisor));
  const lead = members.find((member) => member.isSupervisor);

  const heading = "px-3 pt-1.5 pb-0.5 text-[10px] font-semibold tracking-wider text-gray-400 uppercase";
  const avatar = "flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-100 text-xs font-semibold text-orange-800";

  return (
    <section
      aria-label="Crew"
      className="relative w-80"
      // Closes once focus moves outside the button and its panel.
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <button
        type="button"
        disabled={crew === null}
        aria-expanded={open}
        // Safari does not focus a clicked button by itself, which the blur above relies on.
        onClick={(e) => {
          e.currentTarget.focus();
          setOpen(!open);
        }}
        className="flex w-full items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-left text-sm hover:bg-gray-50 focus:border-orange-400 focus:outline-none disabled:opacity-40"
      >
        <HardHat className="h-4 w-4 shrink-0 text-orange-500" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-gray-900">
          <span className="font-semibold">Crew</span>
          {members.length > 0 && <span className="text-gray-500"> · {lead ? nameOf(personOf(lead.userId)) : "No supervisor"}</span>}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-gray-400 ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>

      {open && (
        <div className="absolute inset-x-0 top-full z-10 mt-1 max-h-96 overflow-y-auto rounded-md border border-gray-200 bg-white py-1 shadow-lg" data-no-scrollbar>
          <p className={heading}>Assigned</p>
          {members.length === 0 && <p className="px-3 py-1.5 text-xs text-gray-500">No technician assigned.</p>}
          <ul>
            {members.map(({ userId, isSupervisor }) => {
              const name = nameOf(personOf(userId));
              return (
                <li key={userId} className="flex items-center gap-2 px-3 py-1">
                  <span aria-hidden className={avatar}>
                    {name.charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-xs font-medium text-gray-900">{name}</span>
                  {isSupervisor ? (
                    <span className="text-xs font-semibold text-orange-700">Supervisor</span>
                  ) : (
                    <button type="button" onClick={() => void change(() => makeSupervisor(companyId, installationId, userId, getAuthToken()), "Could not set the supervisor.")} aria-label={`Make ${name} the supervisor`} className="rounded px-1.5 py-0.5 text-xs text-gray-500 hover:bg-orange-50 hover:text-orange-700 focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:outline-none">
                      Make supervisor
                    </button>
                  )}
                  <button type="button" onClick={() => void remove(userId, name)} aria-label={`Remove ${name}`} className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-red-700 focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:outline-none">
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>

          <p className={`${heading} mt-1 border-t border-gray-100 pt-2`}>Add to crew</p>
          {available.length === 0 && <p className="px-3 py-1.5 text-xs text-gray-500">No technicians available</p>}
          {available.map((person) => (
            <button
              key={person.userId}
              type="button"
              onClick={() => void change(() => assignTechnician(companyId, installationId, person.userId, getAuthToken()), "Could not assign this technician.")}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-gray-900 hover:bg-orange-50 focus:bg-orange-50 focus:outline-none"
            >
              <UserPlus className="h-3.5 w-3.5 shrink-0 text-orange-500" aria-hidden />
              <span className="truncate">{nameOf(person)}</span>
            </button>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-1 text-right text-sm text-red-600">
          {error}
        </p>
      )}
    </section>
  );
}
