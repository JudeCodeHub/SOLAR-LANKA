import type { SiteVisitStatus } from "@/lib/api/site-visits";

const STATUS_STYLES: Record<SiteVisitStatus, { label: string; className: string }> = {
  requested: { label: "Requested", className: "bg-amber-100 text-amber-700" },
  alternatives_offered: { label: "Waiting on customer", className: "bg-blue-50 text-blue-700" },
  confirmed: { label: "Confirmed", className: "bg-green-50 text-green-700" },
  cancelled: { label: "Cancelled", className: "bg-red-50 text-red-600" },
  completed: { label: "Completed", className: "bg-gray-100 text-gray-600" },
};

export function SiteVisitStatusBadge({ status }: { status: SiteVisitStatus }) {
  const { label, className } = STATUS_STYLES[status];
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${className}`}>
      {label}
    </span>
  );
}
