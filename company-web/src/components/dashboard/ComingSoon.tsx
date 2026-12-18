import type { LucideIcon } from "lucide-react";

export function ComingSoon({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <div className="flex min-h-[28rem] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-amber-200 bg-white/60 px-6 py-16 text-center">
      <div
        className="flex h-14 w-14 items-center justify-center rounded-full"
        style={{ backgroundColor: "color-mix(in srgb, var(--brand-orange) 15%, white)" }}
      >
        <Icon className="h-7 w-7" style={{ color: "var(--brand-orange)" }} />
      </div>
      <div>
        <h1 className="mb-1.5 text-xl font-semibold text-gray-900">{title}</h1>
        <p className="mx-auto max-w-md text-sm text-gray-600">{description}</p>
      </div>
      <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-500">
        Coming soon
      </span>
    </div>
  );
}
