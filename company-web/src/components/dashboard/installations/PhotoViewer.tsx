"use client";

import { ChevronLeft, ChevronRight, Download, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { downloadEvidence } from "@/lib/api/installations";
import { getAuthToken } from "@/lib/auth-client";

/** Columns by number of photographs, so a row is always filled. */
const COLUMNS: Record<number, string> = {
  1: "max-w-xl grid-cols-1",
  2: "grid-cols-1 sm:grid-cols-2",
  3: "grid-cols-1 sm:grid-cols-3",
  4: "grid-cols-2 lg:grid-cols-4",
};

const control = "rounded-md border border-gray-300 bg-white p-2 text-gray-700 shadow-sm hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:outline-none";

/** Proof photographs are private, so each is fetched with the session and shown from memory. */
export function PhotoViewer({
  companyId,
  installationId,
  assetIds,
  label,
}: {
  companyId: string;
  installationId: string;
  assetIds: string[];
  label: string;
}) {
  const [urls, setUrls] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  /** The photograph shown at full size, if any. */
  const [open, setOpen] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const key = assetIds.join();
  const count = assetIds.length;
  const columns = COLUMNS[count] ?? "grid-cols-2 sm:grid-cols-3";

  useEffect(() => {
    let cancelled = false;
    let made: string[] = [];
    Promise.all(key.split(",").map((id) => downloadEvidence(companyId, installationId, id, getAuthToken())))
      .then((files) => {
        if (cancelled) return;
        made = files.map((file) => URL.createObjectURL(file));
        setUrls(made);
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      made.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [companyId, installationId, key]);

  useEffect(() => {
    if (open !== null && !dialog.current?.open) dialog.current?.showModal();
  }, [open]);

  if (failed) return <p className="text-sm text-red-600">Could not load the photographs.</p>;
  if (!urls) {
    return (
      <div className={`grid gap-3 ${columns}`} aria-label="Loading photographs">
        {assetIds.map((id) => (
          <div key={id} className="aspect-[4/3] animate-pulse rounded-lg bg-gray-100" />
        ))}
      </div>
    );
  }

  const step = (by: number) => setOpen((i) => (i === null ? i : (i + by + urls.length) % urls.length));

  return (
    <>
      <ul className={`grid gap-3 ${columns}`}>
        {urls.map((url, i) => (
          <li key={url}>
            <button type="button" onClick={() => setOpen(i)} aria-label={`View photograph ${i + 1} of ${urls.length}`} className="block aspect-[4/3] w-full cursor-zoom-in overflow-hidden rounded-lg border border-gray-200 transition-colors hover:border-orange-400 focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:outline-none">
              {/* eslint-disable-next-line @next/next/no-img-element -- a private in-memory file, which next/image cannot load */}
              <img src={url} alt="" className="h-full w-full object-cover" />
            </button>
          </li>
        ))}
      </ul>

      {/* A native dialog closes on Escape and returns focus to the photograph that opened it. */}
      <dialog
        ref={dialog}
        aria-label={`${label} photographs`}
        onClose={() => setOpen(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") step(-1);
          if (e.key === "ArrowRight") step(1);
        }}
        className="m-auto w-[min(72rem,94vw)] max-w-none rounded-xl bg-white p-4 backdrop:bg-black/80"
      >
        {open !== null && urls[open] && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <p className="mr-auto text-sm font-semibold text-gray-900">
                {label} · {open + 1} of {urls.length}
              </p>
              <a href={urls[open]} download={`${label} ${open + 1}`} aria-label="Download photograph" className={control}>
                <Download className="h-4 w-4" aria-hidden />
              </a>
              <button type="button" autoFocus onClick={() => dialog.current?.close()} aria-label="Close" className={control}>
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={urls[open]} alt={`${label}, photograph ${open + 1} of ${urls.length}`} className="mx-auto max-h-[75vh] max-w-full rounded-lg" />
            {urls.length > 1 && (
              <div className="flex justify-center gap-3">
                <button type="button" onClick={() => step(-1)} aria-label="Previous photograph" className={control}>
                  <ChevronLeft className="h-4 w-4" aria-hidden />
                </button>
                <button type="button" onClick={() => step(1)} aria-label="Next photograph" className={control}>
                  <ChevronRight className="h-4 w-4" aria-hidden />
                </button>
              </div>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
