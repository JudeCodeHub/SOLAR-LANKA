import type { EnquiryStatus } from "@/lib/api/enquiries";

const STATUS_STYLES: Record<EnquiryStatus, { label: string; className: string }> = {
  submitted: { label: "New", className: "bg-amber-100 text-amber-700" },
  viewed: { label: "Opened", className: "bg-blue-50 text-blue-700" },
  responding: { label: "Responding", className: "bg-orange-100 text-orange-700" },
  closed: { label: "Closed", className: "bg-gray-100 text-gray-600" },
  cancelled: { label: "Withdrawn", className: "bg-red-50 text-red-600" },
};

export function EnquiryStatusBadge({ status }: { status: EnquiryStatus }) {
  const { label, className } = STATUS_STYLES[status];
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${className}`}>
      {label}
    </span>
  );
}
