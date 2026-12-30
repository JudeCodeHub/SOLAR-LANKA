import type { Job } from "@/lib/api/installations";

/** Dates of work are read in Sri Lanka, wherever the browser is. */
export const workDay = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Colombo" });

export const customerOf = (job: Job) => job.customerName ?? "Customer";

export const sizeOf = (job: Job) => (job.capacityKwp ? `${Number(job.capacityKwp)} kWp` : "—");
