"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";

/** A window in the middle of the screen. Escape or a click outside closes it. */
export function Popup({
  title,
  subtitle,
  actions,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  /** Buttons beside Close, in the top right corner. */
  actions?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);

  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog itself.
        if (e.target === dialog.current) dialog.current.close();
      }}
      className="m-auto max-h-[92dvh] w-[min(30rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-xl bg-white p-0 shadow-2xl backdrop:bg-gray-900/50"
    >
      <div className="flex max-h-[92dvh] flex-col">
        <header className="flex items-center gap-2 border-b border-gray-200 px-5 py-3">
          <div className="mr-auto min-w-0">
            <h2 className="truncate text-base font-semibold text-gray-900">{title}</h2>
            {subtitle && <p className="text-xs text-gray-500">{subtitle}</p>}
          </div>
          {actions}
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto" data-no-scrollbar>
          {children}
        </div>
      </div>
    </dialog>
  );
}
