import Image from "next/image";
import { CalendarDays, ImageIcon } from "lucide-react";

import type { PromotionStatus } from "@/lib/api/promotions";

export const STATUS: Record<PromotionStatus, { label: string; tone: string }> = {
  live: { label: "Live", tone: "bg-green-600 text-white" },
  scheduled: { label: "Scheduled", tone: "bg-amber-400 text-gray-900" },
  ended: { label: "Ended", tone: "bg-gray-700 text-white" },
  archived: { label: "Archived", tone: "bg-gray-100 text-gray-700" },
};

/** Dates of offers are read in Sri Lanka, wherever the browser is. */
export const offerDay = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Colombo" });

export function periodText(status: PromotionStatus, startsAt: string | null, endsAt: string | null) {
  if (status === "scheduled" && startsAt) return `Starts ${offerDay(startsAt)}`;
  if (!endsAt) return "No end date";
  return `${status === "ended" ? "Ended" : "Ends"} ${offerDay(endsAt)}`;
}

/** An offer as it is presented to customers; also used for the preview while writing one. */
export function PromotionCard({
  title,
  description,
  imageUrl,
  status,
  period,
  children,
}: {
  title: string;
  description: string | null;
  imageUrl: string | null;
  status: PromotionStatus;
  period: string;
  /** Actions, shown along the foot of the card. */
  children?: React.ReactNode;
}) {
  const faded = status === "ended" || status === "archived";
  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="relative aspect-video bg-orange-50">
        {imageUrl ? (
          // Already sized by the image service, and a preview is a local address.
          <Image src={imageUrl} alt="" fill unoptimized className={`object-cover ${faded ? "grayscale" : ""}`} />
        ) : (
          <ImageIcon className="absolute inset-0 m-auto h-8 w-8 text-orange-300" />
        )}
        <span className={`absolute top-3 left-3 rounded-lg px-2.5 py-1 text-xs font-semibold shadow ${STATUS[status].tone}`}>{STATUS[status].label}</span>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <h3 className="font-semibold break-words text-gray-900">{title}</h3>
        {description && <p className="line-clamp-3 text-sm break-words text-gray-600">{description}</p>}
        <p className="mt-auto flex items-center gap-1.5 pt-2 text-xs text-gray-500">
          <CalendarDays className="h-3.5 w-3.5" />
          {period}
        </p>
      </div>
      {children && <div className="flex justify-end gap-1 border-t border-gray-100 px-3 py-2">{children}</div>}
    </article>
  );
}
