"use client";

import { Download, X } from "lucide-react";

import { PrintCopy, savePdf } from "./print";
import { QuotationDocument, type DocumentData } from "./QuotationDocument";

/** An issued quotation in a window of its own. */
export function QuotationViewer({
  title,
  fileName,
  data,
  onClose,
}: {
  title: string;
  /** Names the saved PDF. */
  fileName: string;
  data: DocumentData;
  onClose: () => void;
}) {
  return (
    <>
      <dialog
        ref={(node) => {
          if (node && !node.open) node.showModal();
        }}
        onCancel={(e) => {
          e.preventDefault();
          onClose();
        }}
        aria-label={title}
        className="m-auto h-[92dvh] w-[min(52rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-xl bg-[#fdf6ec] p-0 shadow-2xl backdrop:bg-gray-900/50"
      >
        <div className="flex h-full flex-col">
          <header className="flex items-center gap-3 border-b border-amber-100 bg-white px-4 py-2.5">
            <h2 className="text-base font-semibold text-gray-900">{title}</h2>
            <button
              type="button"
              onClick={() => savePdf(fileName)}
              aria-label="Download PDF"
              title="Download PDF"
              className="ml-auto rounded-md p-1.5 text-gray-700 hover:bg-orange-50 hover:text-orange-700"
            >
              <Download className="h-5 w-5" />
            </button>
            <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 hover:bg-gray-100">
              <X className="h-5 w-5" />
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto p-4" data-no-scrollbar>
            <QuotationDocument data={data} />
          </div>
        </div>
      </dialog>
      <PrintCopy data={data} />
    </>
  );
}
