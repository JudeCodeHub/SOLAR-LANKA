"use client";

import { ChevronRight, Plus, Search, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { CustomerAvatar } from "@/components/dashboard/enquiries/CustomerAvatar";
import { brand, primary } from "@/components/dashboard/site-visits/labels";
import { dayLabel } from "@/components/dashboard/site-visits/time";
import { ApiError } from "@/lib/api/client";
import { getTeam, type Invitation, type Team } from "@/lib/api/team";
import { getAuthToken } from "@/lib/auth-client";

import { AddTechnicianDialog } from "./AddTechnicianDialog";
import { localMobile, todayOf } from "./format";
import { InvitationPanel } from "./InvitationPanel";
import { TechnicianPanel } from "./TechnicianPanel";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "invited", label: "Invited" },
] as const;

const row = "flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-gray-50 focus-visible:bg-orange-50 focus-visible:outline-none";

export function TeamView() {
  const { company } = useDashboard();
  const [team, setTeam] = useState<Team | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["value"]>("all");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  // Kept as a copy, so the panel stays open while a new code replaces the invitation.
  const [openInvite, setOpenInvite] = useState<Invitation | null>(null);
  const [adding, setAdding] = useState(false);
  const companyId = company?.id;

  const load = useCallback(async () => {
    if (!companyId) return;
    setTeam(await getTeam(companyId, getAuthToken()));
    setError(null);
  }, [companyId]);

  useEffect(() => {
    if (!companyId) return;
    let cancelled = false;
    getTeam(companyId, getAuthToken())
      .then((found) => {
        if (!cancelled) setTeam(found);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load the team.");
      });
    return () => {
      cancelled = true;
    };
  }, [companyId]);

  if (!company || !team) {
    if (error) return <p className="text-sm text-red-600">{error}</p>;
    return <p className="text-sm text-gray-500">Loading...</p>;
  }

  const needle = query.trim().toLowerCase();
  const matches = (name: string | null, mobile: string | null) => !needle || `${name ?? ""} ${mobile ? localMobile(mobile) : ""}`.toLowerCase().includes(needle);
  const technicians = filter === "invited" ? [] : team.technicians.filter((person) => matches(person.name, person.mobile));
  const invited = filter === "active" ? [] : team.invited.filter((invite) => matches(invite.name, invite.mobile));
  const openPerson = team.technicians.find((person) => person.userId === openId);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-xl font-semibold text-gray-900">Team</h1>
        <label className="flex items-center gap-2 rounded-full border border-gray-200 bg-white px-3.5 py-2 focus-within:border-orange-400">
          <Search className="h-4 w-4 text-gray-400" aria-hidden />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search technicians" className="w-48 bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none" />
        </label>
        <button type="button" onClick={() => setAdding(true)} className={`${primary} flex items-center gap-1.5 py-2`} style={brand}>
          <Plus className="h-4 w-4" aria-hidden />
          Add technician
        </button>
      </div>

      <div className="flex w-fit rounded-full bg-gray-100 p-1" role="group" aria-label="Show">
        {FILTERS.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={filter === option.value}
            onClick={() => setFilter(option.value)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${filter === option.value ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900"}`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        {technicians.length + invited.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-16">
            <Users className="h-8 w-8 text-gray-300" aria-hidden />
            <p className="text-sm font-semibold text-gray-700">{needle ? "No matching technicians" : filter === "invited" ? "No open invitations" : "No technicians registered"}</p>
          </div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {technicians.map((person) => {
              const today = todayOf(person);
              return (
                <li key={person.userId}>
                  <button type="button" onClick={() => setOpenId(person.userId)} className={row}>
                    <CustomerAvatar name={person.name} image={null} size="h-10 w-10" />
                    <span className="min-w-0 flex-1 sm:w-56 sm:flex-none">
                      <span className="block truncate text-sm font-semibold text-gray-900">{person.name}</span>
                      <span className="block text-xs text-gray-500">{person.mobile ? localMobile(person.mobile) : `Joined ${dayLabel(person.joinedAt)}`}</span>
                    </span>
                    <span className="flex items-center gap-2 text-sm text-gray-700 sm:flex-1">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${today.dot}`} aria-hidden />
                      {today.text}
                    </span>
                    <span className="hidden rounded-md bg-green-50 px-2 py-1 text-xs font-semibold text-green-700 sm:inline">Active</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
                  </button>
                </li>
              );
            })}
            {invited.map((invite) => (
              <li key={invite.id}>
                <button type="button" onClick={() => setOpenInvite(invite)} className={row}>
                  <CustomerAvatar name={invite.name ?? "Technician"} image={null} size="h-10 w-10" />
                  <span className="min-w-0 flex-1 sm:w-56 sm:flex-none">
                    <span className="block truncate text-sm font-semibold text-gray-900">{invite.name ?? "Technician"}</span>
                    {invite.mobile && <span className="block text-xs text-gray-500">{localMobile(invite.mobile)}</span>}
                  </span>
                  <span className="text-sm text-gray-500 sm:flex-1">Invited {dayLabel(invite.createdAt)}</span>
                  <span className={`hidden rounded-md px-2 py-1 text-xs font-semibold sm:inline ${invite.expired ? "bg-gray-100 text-gray-600" : "bg-amber-50 text-amber-800"}`}>{invite.expired ? "Expired" : "Invited"}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {openPerson && <TechnicianPanel key={openPerson.userId} companyId={company.id} person={openPerson} onChanged={load} onClose={() => setOpenId(null)} />}
      {openInvite && <InvitationPanel key={openInvite.id} companyId={company.id} companyName={company.name} invitation={openInvite} onChanged={load} onClose={() => setOpenInvite(null)} />}
      {adding && <AddTechnicianDialog companyId={company.id} companyName={company.name} onAdded={load} onClose={() => setAdding(false)} />}
    </div>
  );
}
