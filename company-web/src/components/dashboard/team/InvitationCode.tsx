"use client";

import { Check, Copy, Send } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";

import { brand, primary, secondary } from "@/components/dashboard/site-visits/labels";
import { dayLabel } from "@/components/dashboard/site-visits/time";
import type { NewInvite } from "@/lib/api/team";

/** A new invitation, shown once: the server cannot read the code back. */
export function InvitationCode({ invite, mobile, companyName }: { invite: NewInvite; mobile: string; companyName: string }) {
  const [copied, setCopied] = useState(false);
  const message = `${companyName} has invited you to join its technician team on Solar Lanka. Invitation code: ${invite.code}. The code expires on ${dayLabel(invite.expiresAt)}.`;

  async function copy() {
    await navigator.clipboard.writeText(invite.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <QRCodeSVG value={invite.code} size={168} title="Invitation QR code" />
      <code className="rounded-lg bg-gray-100 px-4 py-2 font-mono text-lg font-semibold tracking-widest text-gray-900">{invite.code}</code>
      <p className="text-xs text-gray-500">Single use. Expires {dayLabel(invite.expiresAt)}.</p>
      <div className="flex gap-2">
        <button type="button" onClick={() => void copy()} className={`${secondary} flex items-center gap-1.5`}>
          {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
          {copied ? "Copied" : "Copy code"}
        </button>
        <a href={`https://wa.me/${mobile.replace(/\D/g, "").replace(/^0/, "94")}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" className={`${primary} flex items-center gap-1.5`} style={brand}>
          <Send className="h-4 w-4" aria-hidden />
          Send by WhatsApp
        </a>
      </div>
    </div>
  );
}
