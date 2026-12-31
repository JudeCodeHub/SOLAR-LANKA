"use client";

import { useState } from "react";
import { toast } from "sonner";

import { useConfirm } from "@/components/dashboard/ConfirmDialog";
import { brand, primary, secondary } from "@/components/dashboard/site-visits/labels";
import { dayLabel } from "@/components/dashboard/site-visits/time";
import { ApiError } from "@/lib/api/client";
import { createTeamInvite, revokeTeamInvite, type Invitation, type NewInvite } from "@/lib/api/team";
import { getAuthToken } from "@/lib/auth-client";

import { localMobile } from "./format";
import { InvitationCode } from "./InvitationCode";
import { Popup } from "./Popup";

export function InvitationPanel({
  companyId,
  companyName,
  invitation,
  onChanged,
  onClose,
}: {
  companyId: string;
  companyName: string;
  invitation: Invitation;
  onChanged: () => Promise<void>;
  onClose: () => void;
}) {
  const confirm = useConfirm();
  const [fresh, setFresh] = useState<NewInvite | null>(null);
  // A new code replaces the invitation, so the one to cancel is then the new one.
  const [currentId, setCurrentId] = useState(invitation.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { name, mobile } = invitation;

  async function run(action: () => Promise<void>, failure: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : failure);
    } finally {
      setBusy(false);
    }
  }

  const sendNew = () =>
    run(async () => {
      await revokeTeamInvite(companyId, currentId, getAuthToken());
      const invite = await createTeamInvite(companyId, { name: name!, mobile: mobile! }, getAuthToken());
      setFresh(invite);
      setCurrentId(invite.id);
      await onChanged();
    }, "A new code could not be created.");

  async function cancel() {
    const approved = await confirm({ title: "Cancel invitation?", message: "The invitation code will stop working.", action: "Cancel invitation" });
    if (!approved) return;
    await run(async () => {
      await revokeTeamInvite(companyId, currentId, getAuthToken());
      await onChanged();
      toast.success("Invitation cancelled");
      onClose();
    }, "The invitation could not be cancelled.");
  }

  return (
    <Popup title={name ?? "Technician"} subtitle={mobile ? localMobile(mobile) : undefined} onClose={onClose}>
      <div className="flex flex-col gap-4 px-5 py-4">
        {fresh ? (
          <InvitationCode invite={fresh} mobile={mobile!} companyName={companyName} />
        ) : (
          <p className="text-sm text-gray-600">
            {invitation.expired ? "Code expired" : "Code expires"} {dayLabel(invitation.expiresAt)}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          {!fresh && name && mobile && (
            <button type="button" disabled={busy} onClick={() => void sendNew()} className={primary} style={brand}>
              Create new code
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => void cancel()} className={secondary}>
            Cancel invitation
          </button>
        </div>
      </div>
    </Popup>
  );
}
