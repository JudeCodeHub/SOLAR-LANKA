"use client";

import { X } from "lucide-react";
import { useState } from "react";

import { brand, field, primary } from "@/components/dashboard/site-visits/labels";
import { ApiError } from "@/lib/api/client";
import { createTeamInvite, type NewInvite } from "@/lib/api/team";
import { getAuthToken } from "@/lib/auth-client";

import { InvitationCode } from "./InvitationCode";

export function AddTechnicianDialog({ companyId, companyName, onAdded, onClose }: { companyId: string; companyName: string; onAdded: () => Promise<void>; onClose: () => void }) {
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [invite, setInvite] = useState<NewInvite | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setInvite(await createTeamInvite(companyId, { name, mobile }, getAuthToken()));
      await onAdded();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The invitation could not be created.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={(node) => {
        if (node && !node.open) node.showModal();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      aria-labelledby="add-technician"
      className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-xl bg-white p-0 shadow-2xl backdrop:bg-gray-900/50"
    >
      <header className="flex items-center justify-between gap-3 border-b border-gray-200 px-5 py-3">
        <h2 id="add-technician" className="text-base font-semibold text-gray-900">
          {invite ? name : "Add technician"}
        </h2>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 hover:bg-gray-100">
          <X className="h-5 w-5" />
        </button>
      </header>
      <div className="px-5 py-4">
        {invite ? (
          <InvitationCode invite={invite} mobile={mobile} companyName={companyName} />
        ) : (
          <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3">
            <label className="text-xs text-gray-500">
              Full name
              <input autoFocus required minLength={2} maxLength={120} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} className={field} />
            </label>
            <label className="text-xs text-gray-500">
              Mobile number
              <input type="tel" inputMode="tel" required autoComplete="off" placeholder="077 123 4567" value={mobile} onChange={(e) => setMobile(e.target.value)} className={field} />
            </label>
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy} className={`${primary} mt-1 py-2`} style={brand}>
              {busy ? "Creating…" : "Create invitation"}
            </button>
          </form>
        )}
      </div>
    </dialog>
  );
}
