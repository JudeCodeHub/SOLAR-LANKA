"use client";

import { ChevronDown, HardHat } from "lucide-react";
import { useEffect, useState } from "react";

import { ApiError } from "@/lib/api/client";
import { listAssignments, listTechnicians, type Technician } from "@/lib/api/installations";
import { getAuthToken } from "@/lib/auth-client";

const nameOf = (technician: Technician | undefined) => technician?.name ?? technician?.email ?? "Former technician";

/** Everyone who has been booked to this job. */
export function TechnicianCard({ companyId, installationId }: { companyId: string; installationId: string }) {
  const [names, setNames] = useState<{ id: string; name: string }[] | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listTechnicians(companyId, getAuthToken()), listAssignments(companyId, installationId, getAuthToken())])
      .then(([people, rows]) => {
        if (!cancelled) setNames(rows.map((row) => ({ id: row.technicianId, name: nameOf(people.find((person) => person.userId === row.technicianId)) })));
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load technicians.");
      });
    return () => {
      cancelled = true;
    };
  }, [companyId, installationId]);

  return (
    <section
      aria-label="Technicians"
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
        disabled={!names?.length}
        aria-expanded={open}
        // Safari does not focus a clicked button by itself, which the blur above relies on.
        onClick={(e) => {
          e.currentTarget.focus();
          setOpen(!open);
        }}
        className="flex w-full items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-left text-sm hover:bg-gray-50 focus:border-orange-400 focus:outline-none disabled:hover:bg-white"
      >
        <HardHat className="h-4 w-4 shrink-0 text-orange-500" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-gray-900">
          <span className="font-semibold">Technicians</span>
          {names && <span className="text-gray-500"> · {names.length ? names.map((person) => person.name).join(", ") : "None booked"}</span>}
        </span>
        {!!names?.length && <ChevronDown className={`h-4 w-4 shrink-0 text-gray-400 ${open ? "rotate-180" : ""}`} aria-hidden />}
      </button>

      {open && (
        <ul className="absolute inset-x-0 top-full z-10 mt-1 max-h-96 overflow-y-auto rounded-md border border-gray-200 bg-white py-1 shadow-lg" data-no-scrollbar>
          {names?.map(({ id, name }) => (
            <li key={id} className="flex items-center gap-2 px-3 py-1">
              <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-100 text-xs font-semibold text-orange-800">
                {name.charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 truncate text-xs font-medium text-gray-900">{name}</span>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p role="alert" className="mt-1 text-right text-sm text-red-600">
          {error}
        </p>
      )}
    </section>
  );
}
