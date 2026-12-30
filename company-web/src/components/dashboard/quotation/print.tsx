import { createPortal } from "react-dom";

import { QuotationDocument, type DocumentData } from "./QuotationDocument";

/** The browser's print window offers "Save as PDF" and names the file after the page title. */
export function savePdf(fileName: string) {
  const pageTitle = document.title;
  document.title = fileName;
  window.addEventListener("afterprint", () => (document.title = pageTitle), { once: true });
  window.print();
}

/** A second copy outside the app, which is the only thing that prints. */
export function PrintCopy({ data }: { data: DocumentData }) {
  return (
    <PrintRoot>
      <QuotationDocument data={data} />
    </PrintRoot>
  );
}

export function PrintRoot({ children }: { children: React.ReactNode }) {
  return createPortal(<div id="print-root">{children}</div>, document.body);
}
