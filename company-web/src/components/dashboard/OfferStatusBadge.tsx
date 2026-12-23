import type { RevisionStatus } from "@/lib/api/quotations";

const STATUS_STYLES: Record<RevisionStatus, { label: string; className: string }> = {
  draft: { label: "Draft", className: "bg-amber-100 text-amber-700" },
  sent: { label: "Sent", className: "bg-blue-50 text-blue-700" },
  revised: { label: "Revised", className: "bg-orange-100 text-orange-700" },
  accepted: { label: "Accepted", className: "bg-green-50 text-green-700" },
  declined: { label: "Declined", className: "bg-red-50 text-red-600" },
  expired: { label: "Expired", className: "bg-gray-100 text-gray-600" },
  withdrawn: { label: "Withdrawn", className: "bg-red-50 text-red-600" },
};

export function OfferStatusBadge({ status }: { status: RevisionStatus | null }) {
  if (!status) {
    return (
      <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-600">
        No draft
      </span>
    );
  }
  const { label, className } = STATUS_STYLES[status];
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${className}`}>
      {label}
    </span>
  );
}
