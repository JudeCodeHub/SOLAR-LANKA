// The inbox layout holds this panel back until the list has loaded.
export const instant = false;

import { Sun } from "lucide-react";

export default function EnquiriesPage() {
  return (
    <div className="flex min-h-[24rem] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-amber-200 bg-white/60 px-6 text-center">
      <Sun className="h-10 w-10" style={{ color: "var(--brand-orange)" }} />
      <p className="text-base font-semibold text-gray-900">No request selected</p>
    </div>
  );
}
