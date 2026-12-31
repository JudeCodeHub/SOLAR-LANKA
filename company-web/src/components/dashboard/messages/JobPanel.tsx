"use client";

import { CalendarPlus, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";

import { brand, primary, visitLabel } from "@/components/dashboard/site-visits/labels";
import { slotLabel } from "@/components/dashboard/site-visits/time";
import { MILESTONE_LABELS } from "@/lib/api/installations";
import type { Thread } from "@/lib/api/messages";

const stepOf = (job: Thread["jobs"][number]) => (job.cancelled ? "Cancelled" : job.currentKind ? MILESTONE_LABELS[job.currentKind] : "Completed");

/** The line under the name in the chat: the customer's district. */
export function summaryOf(thread: Thread) {
  if (thread.kind === "technician") return "Technician";
  return thread.jobs.find((job) => job.district)?.district ?? "Customer";
}

/** Opens over the right side of the screen. */
export function JobDetails({ thread, onClose }: { thread: Thread; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const title = thread.kind === "customer" ? "Job details" : "Booked visits";

  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        // A click outside the panel lands on the dialog itself.
        if (e.target === dialog.current) dialog.current.close();
      }}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-80 max-w-full bg-white shadow-xl transition-transform duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] backdrop:bg-black/20 motion-reduce:transition-none starting:open:translate-x-full"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto" data-no-scrollbar>
          <JobPanel thread={thread} />
        </div>
      </div>
    </dialog>
  );
}

/** The work a chat is about: a customer's installations, or a technician's visits. */
function JobPanel({ thread }: { thread: Thread }) {
  if (thread.kind === "technician") {
    return (
      <div className="flex flex-col gap-3 p-4">
        {thread.visits.length === 0 && <p className="text-sm text-gray-500">No visits booked</p>}
        {thread.visits.map((visit) => (
          <Link key={`${visit.installationId}-${visit.startsAt}`} href={`/dashboard/installations/${visit.installationId}`} className="rounded-lg border border-gray-200 px-3 py-2 text-sm hover:border-orange-300">
            <span className="block font-semibold break-words text-gray-900">{visit.customerName}</span>
            <span className="block text-gray-600">
              {visitLabel(visit)} · {visit.lead ? "Lead" : "Helper"}
            </span>
            <span className="block text-gray-600">{slotLabel(visit.startsAt, visit.endsAt)}</span>
          </Link>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col divide-y divide-gray-100">
      {thread.jobs.length === 0 && <p className="p-4 text-sm text-gray-500">No installations</p>}
      {thread.jobs.map((job) => (
        <section key={job.installationId} className="flex flex-col gap-3 p-4 text-sm">
          <Link href={`/dashboard/installations/${job.installationId}`} className="font-semibold text-gray-900 underline-offset-4 hover:underline">
            {job.district ? `Installation in ${job.district}` : "Installation"}
          </Link>
          <dl className="flex flex-col gap-2">
            <div>
              <dt className="text-xs text-gray-500">Current step</dt>
              <dd className="text-gray-900">{stepOf(job)}</dd>
            </div>
            {job.nextVisit && (
              <div>
                <dt className="text-xs text-gray-500">Next visit</dt>
                <dd className="text-gray-900">{visitLabel(job.nextVisit)}</dd>
                <dd className="text-gray-600">{slotLabel(job.nextVisit.startsAt, job.nextVisit.endsAt)}</dd>
              </div>
            )}
          </dl>
          {/* Design and permits are office work; a finished job is visited only for a repair. */}
          {!job.cancelled && job.currentKind !== "system_design" && job.currentKind !== "permits_and_approvals" && (
            <Link href={`/dashboard/site-visits?book=${job.installationId}`} className={`${primary} inline-flex items-center justify-center gap-1.5`} style={brand}>
              <CalendarPlus className="h-4 w-4" aria-hidden />
              Book visit
            </Link>
          )}
        </section>
      ))}
    </div>
  );
}
