"use client";

import { createContext, useCallback, useContext, useState } from "react";

export type ConfirmOptions = {
  title: string;
  message: string;
  action: string;
  cancel?: string;
};

type Pending = ConfirmOptions & { resolve: (confirmed: boolean) => void };

const ConfirmContext = createContext<(options: ConfirmOptions) => Promise<boolean>>(async () => false);

/** Asks the user to approve an action. Resolves to `true` only when they do. */
export const useConfirm = () => useContext(ConfirmContext);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);

  const ask = useCallback(
    (options: ConfirmOptions) => new Promise<boolean>((resolve) => setPending({ ...options, resolve })),
    [],
  );

  function answer(confirmed: boolean) {
    pending?.resolve(confirmed);
    setPending(null);
  }

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {pending && (
        // A modal <dialog> sits above any other open dialog, such as the quotation editor.
        <dialog
          ref={(node) => {
            if (node && !node.open) node.showModal();
          }}
          onCancel={(e) => {
            e.preventDefault();
            answer(false);
          }}
          aria-labelledby="confirm-title"
          aria-describedby="confirm-message"
          className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-xl border border-gray-200 bg-white p-5 shadow-2xl backdrop:bg-gray-900/40"
        >
          <h2 id="confirm-title" className="text-base font-semibold text-gray-900">
            {pending.title}
          </h2>
          <p id="confirm-message" className="mt-1.5 text-sm text-gray-600">
            {pending.message}
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              autoFocus
              onClick={() => answer(false)}
              className="rounded-md border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              {pending.cancel ?? "Cancel"}
            </button>
            <button
              type="button"
              onClick={() => answer(true)}
              className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
            >
              {pending.action}
            </button>
          </div>
        </dialog>
      )}
    </ConfirmContext.Provider>
  );
}
