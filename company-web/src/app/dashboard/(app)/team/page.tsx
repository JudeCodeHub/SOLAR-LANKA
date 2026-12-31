"use client";

import { Check, Copy, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { LeaveCard } from "@/components/dashboard/LeaveCard";
import { useConfirm } from "@/components/dashboard/ConfirmDialog";
import { ApiError } from "@/lib/api/client";
import {
  createTeamInvite,
  listTeamInvites,
  listTeamMembers,
  revokeTeamInvite,
  type Invite,
  type InviteStatus,
  type Member,
  type MembershipRole,
  type NewInvite,
} from "@/lib/api/team";
import { getAuthToken } from "@/lib/auth-client";

const ROLE_LABELS: Record<MembershipRole, string> = {
  company_admin: "Company admin",
  sales: "Sales",
  technician: "Technician",
};

const INVITE_STATUS_STYLES: Record<InviteStatus, { label: string; className: string }> = {
  active: { label: "Active", className: "bg-amber-100 text-amber-700" },
  used: { label: "Used", className: "bg-green-50 text-green-700" },
  revoked: { label: "Revoked", className: "bg-gray-100 text-gray-600" },
  expired: { label: "Expired", className: "bg-gray-100 text-gray-600" },
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function memberLabel(member: Member) {
  return member.name ?? member.email ?? member.userId.slice(0, 8);
}

function NewInviteReveal({ invite }: { invite: NewInvite }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    await navigator.clipboard.writeText(invite.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
      <p className="text-xs font-medium text-amber-800">
        Provide this code to the technician. Single use. Expires {formatDate(invite.expiresAt)}.
      </p>
      <div className="flex items-center gap-2">
        <code className="rounded-lg bg-white px-3 py-2 font-mono text-sm tracking-wider text-gray-900">
          {invite.code}
        </code>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 hover:border-gray-300"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}

export default function TeamPage() {
  const { company } = useDashboard();
  const confirm = useConfirm();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [newInvite, setNewInvite] = useState<NewInvite | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    async function load() {
      setError(null);
      try {
        const [memberRows, inviteRows] = await Promise.all([
          listTeamMembers(company!.id, getAuthToken()),
          listTeamInvites(company!.id, getAuthToken()),
        ]);
        if (!cancelled) {
          setMembers(memberRows);
          setInvites(inviteRows);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load the team.");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [company, reloadKey]);

  async function handleCreateInvite() {
    if (!company) return;
    setCreateError(null);
    setCreating(true);
    try {
      const invite = await createTeamInvite(company.id, getAuthToken());
      setNewInvite(invite);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.message : "Could not create an invite code.");
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(inviteId: string) {
    if (!company) return;
    const confirmed = await confirm({ title: "Revoke this invite?", message: "The invite code will stop working.", action: "Revoke" });
    if (!confirmed) return;
    try {
      await revokeTeamInvite(company.id, inviteId, getAuthToken());
      toast.success("Invite revoked");
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not revoke the invite.");
    }
  }

  if (!company || members === null || invites === null) {
    if (error) return <p className="text-sm text-red-600">{error}</p>;
    return <p className="text-sm text-gray-500">Loading...</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold text-gray-900">Team</h1>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex flex-col gap-3 rounded-2xl border border-white bg-white/90 p-5 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-gray-900">Invite a technician</p>
            <p className="mt-1 text-xs text-gray-500">
              Single use. Valid for 7 days.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCreateInvite}
            disabled={creating}
            className="shrink-0 rounded-full px-4 py-2 text-sm font-semibold text-white transition-opacity disabled:opacity-50"
            style={{ backgroundColor: "var(--brand-orange)" }}
          >
            {creating ? "Generating..." : "Generate invite code"}
          </button>
        </div>
        {createError && <p className="text-xs text-red-600">{createError}</p>}
        {newInvite && <NewInviteReveal invite={newInvite} />}

        {invites.length > 0 && (
          <div className="mt-2 flex flex-col gap-2">
            <p className="text-xs font-medium text-gray-600">Invite history</p>
            {invites.map((invite) => {
              const style = INVITE_STATUS_STYLES[invite.status];
              return (
                <div key={invite.id} className="flex items-center justify-between gap-3 rounded-lg bg-gray-50 px-3 py-2">
                  <p className="text-sm text-gray-700">
                    Code ending <span className="font-mono">{invite.codeHint}</span> · expires {formatDate(invite.expiresAt)}
                  </p>
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${style.className}`}>
                      {style.label}
                    </span>
                    {invite.status === "active" && (
                      <button
                        type="button"
                        onClick={() => handleRevoke(invite.id)}
                        className="text-xs font-medium text-gray-400 hover:text-red-500"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <LeaveCard companyId={company.id} />

      {members.length === 0 ? (
        <div className="flex min-h-[16rem] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-amber-200 bg-white/60 px-6 py-16 text-center">
          <div
            className="flex h-14 w-14 items-center justify-center rounded-full"
            style={{ backgroundColor: "color-mix(in srgb, var(--brand-orange) 15%, white)" }}
          >
            <Users className="h-7 w-7" style={{ color: "var(--brand-orange)" }} />
          </div>
          <div>
            <h2 className="mb-1.5 text-lg font-semibold text-gray-900">No team members registered</h2>
            <p className="mx-auto max-w-md text-sm text-gray-600">
              Generate an invite code to register a technician.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {members.map((member) => (
            <div
              key={member.userId}
              className="flex items-center justify-between gap-4 rounded-2xl border border-white bg-white/90 p-5 shadow-sm"
            >
              <div>
                <p className="text-sm font-semibold text-gray-900">{memberLabel(member)}</p>
                <p className="mt-1 text-xs text-gray-500">Member since {formatDate(member.createdAt)}</p>
              </div>
              <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700">
                {ROLE_LABELS[member.role]}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
