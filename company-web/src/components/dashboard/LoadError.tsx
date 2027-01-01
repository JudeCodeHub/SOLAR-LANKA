"use client";

import { RefreshCw, TriangleAlert } from "lucide-react";

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex min-h-[28rem] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-amber-200 bg-white/60 px-6 py-16 text-center">
      <TriangleAlert className="h-10 w-10 text-[var(--brand-orange)]" aria-hidden />
      <h1 className="text-xl font-semibold text-gray-900">This page could not be loaded</h1>
      <button type="button" onClick={onRetry} className="inline-flex items-center gap-2 rounded-full bg-[var(--brand-orange)] px-6 py-2.5 text-sm font-semibold text-white">
        <RefreshCw className="h-4 w-4" aria-hidden /> Retry
      </button>
    </div>
  );
}
