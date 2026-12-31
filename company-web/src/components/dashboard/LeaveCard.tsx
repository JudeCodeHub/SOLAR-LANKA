"use client";

import { User } from "lucide-react";
import { useEffect, useState } from "react";

import { field } from "@/components/dashboard/site-visits/labels";
import { Picker } from "@/components/dashboard/site-visits/Picker";
import { dayKey, dayLabel, instant } from "@/components/dashboard/site-visits/time";
import { ApiError } from "@/lib/api/client";
import { addLeave, listCompanyTechnicians, listLeave, removeLeave, type Leave, type Technician } from "@/lib/api/site-visits";
import { getAuthToken } from "@/lib/auth-client";

const label = (day: string) => dayLabel(instant(day, "12:00"));

/** Days a technician is away. Their visits on those days move to Needs attention. */
export function LeaveCard({ companyId }: { companyId: string }) {
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [leave, setLeave] = useState<Leave[]>([]);
  const [technicianId, setTechnicianId] = useState("");
  const [startsOn, setStartsOn] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listCompanyTechnicians(companyId, getAuthToken()), listLeave(companyId, getAuthToken())])
      .then(([people, rows]) => {
        if (cancelled) return;
        setTechnicians(people);
        setLeave(rows);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load technician leave.");
      });
    return () => {
      cancelled = true;
    };
  }, [companyId, version]);

  const nameOf = (id: string) => {
    const person = technicians.find((t) => t.userId === id);
    return person?.name ?? person?.email ?? "Technician";
  };

  async function run(job: () => Promise<unknown>, failure: string) {
    setBusy(true);
    setError(null);
    try {
      await job();
      setVersion((v) => v + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : failure);
    } finally {
      setBusy(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    void run(async () => {
      await addLeave(companyId, { technicianId, startsOn, endsOn }, getAuthToken());
      setTechnicianId("");
      setStartsOn("");
      setEndsOn("");
    }, "Could not record this leave.");
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-white bg-white/90 p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-gray-900">Technician leave</h2>
      <form onSubmit={submit} className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_10rem_10rem_auto]">
        <Picker
          label="Technician"
          heading="Technicians"
          selected={technicianId ? [technicianId] : []}
          onChange={([id]) => setTechnicianId(id)}
          options={technicians.map((person) => ({ value: person.userId, label: nameOf(person.userId), Icon: User }))}
        />
        <label className="text-xs text-gray-500">
          From
          <input
            type="date"
            required
            min={dayKey(new Date())}
            value={startsOn}
            onChange={(e) => {
              setStartsOn(e.target.value);
              if (endsOn < e.target.value) setEndsOn(e.target.value);
            }}
            className={field}
          />
        </label>
        <label className="text-xs text-gray-500">
          To
          <input type="date" required min={startsOn || dayKey(new Date())} value={endsOn} onChange={(e) => setEndsOn(e.target.value)} className={field} />
        </label>
        <button type="submit" disabled={busy || !technicianId || !startsOn || !endsOn} className="rounded-full px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" style={{ backgroundColor: "var(--brand-orange)" }}>
          Record leave
        </button>
      </form>
      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
      {leave.map((row) => (
        <div key={row.id} className="flex items-center justify-between gap-3 rounded-lg bg-gray-50 px-3 py-2">
          <p className="text-sm text-gray-700">
            <span className="font-medium text-gray-900">{nameOf(row.technicianId)}</span> · {label(row.startsOn)}
            {row.endsOn !== row.startsOn && ` to ${label(row.endsOn)}`}
          </p>
          <button type="button" disabled={busy} onClick={() => void run(() => removeLeave(companyId, row.id, getAuthToken()), "Could not remove this leave.")} className="text-xs font-medium text-gray-400 hover:text-red-500">
            Remove
          </button>
        </div>
      ))}
    </div>
  );
}
