import PDFDocument from 'pdfkit';

const NOT_STATED = 'Not stated';

type RevisionLine = {
  position: number;
  description: string;
  quantity: string;
  unitPrice: string | null;
  lineTotal: string | null;
};

export interface RevisionPdfView {
  revisionNumber: number;
  status: string;
  sentAt: string | null;
  validUntil: string | null;
  capacityKwp: string | null;
  subtotal: string | null;
  discount: string | null;
  tax: string | null;
  total: string | null;
  warrantyTerms: string | null;
  exclusions: string | null;
  notes: string | null;
  lines: RevisionLine[];
}

function text(value: string | null): string {
  return value && value.trim() ? value : NOT_STATED;
}

export function pdfHeaders(revisionNumber: number): Record<string, string> {
  const filename = `quotation-r${revisionNumber}.pdf`;
  return {
    'Cache-Control': 'no-store',
    'Content-Disposition': `attachment; filename="${filename}"`,
  };
}

const COLUMNS = [
  { label: '#', width: 20 },
  { label: 'Description', width: 230 },
  { label: 'Qty', width: 70 },
  { label: 'Unit price', width: 90 },
  { label: 'Line total', width: 90 },
];

/** Render a stored quotation revision snapshot as a PDF without recomputing any figure. Ported from the FastAPI backend's `app/services/quotation_pdf.py`. */
export async function renderRevisionPdf(
  companyName: string,
  revision: RevisionPdfView,
): Promise<Buffer> {
  return new Promise((resolvePdf, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 54, bottom: 54, left: 54, right: 54 },
      info: {
        Title: `Quotation revision ${revision.revisionNumber}`,
        Author: 'Solar Lanka (fictional demo)',
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolvePdf(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(20).text(`Quotation - ${companyName}`);
    doc
      .fontSize(10)
      .fillColor('#555')
      .text('Fictional sample document from a portfolio demo.');
    doc.moveDown();
    doc.fillColor('#000').fontSize(11);
    doc.text(`Revision: ${revision.revisionNumber}`);
    doc.text(`Status: ${revision.status}`);
    doc.text(`Sent: ${revision.sentAt ?? NOT_STATED}`);
    doc.text(`Valid until: ${revision.validUntil ?? NOT_STATED}`);
    doc.text(`System capacity (kWp): ${revision.capacityKwp ?? NOT_STATED}`);
    doc.moveDown();

    const left = doc.page.margins.left;
    let y = doc.y;
    doc.fontSize(10).fillColor('#000');
    let x = left;
    for (const column of COLUMNS) {
      doc.rect(x, y, column.width, 18).fillAndStroke('#eeeeee', '#999999');
      doc
        .fillColor('#000')
        .text(column.label, x + 3, y + 4, { width: column.width - 6 });
      x += column.width;
    }
    y += 18;
    for (const line of revision.lines) {
      x = left;
      const values = [
        String(line.position),
        line.description,
        line.quantity,
        line.unitPrice ?? '',
        line.lineTotal ?? '',
      ];
      const rowHeight = 18;
      for (let i = 0; i < COLUMNS.length; i++) {
        doc.rect(x, y, COLUMNS[i]!.width, rowHeight).stroke('#cccccc');
        doc.text(values[i]!, x + 3, y + 4, {
          width: COLUMNS[i]!.width - 6,
          align: i >= 2 ? 'right' : 'left',
        });
        x += COLUMNS[i]!.width;
      }
      y += rowHeight;
      if (y > doc.page.height - doc.page.margins.bottom - 100) {
        doc.addPage();
        y = doc.page.margins.top;
      }
    }
    doc.y = y + 12;

    const totalsX = left + 320;
    for (const [label, value] of [
      ['Subtotal', revision.subtotal ?? ''],
      ['Discount', revision.discount ?? ''],
      ['Tax', revision.tax ?? ''],
      ['Total', revision.total ?? ''],
    ] as const) {
      doc.text(label, totalsX, doc.y, { width: 80, continued: true });
      doc.text(value, { width: 90, align: 'right' });
    }
    doc.moveDown();

    for (const [heading, value] of [
      ['Warranty terms', revision.warrantyTerms],
      ['Exclusions', revision.exclusions],
      ['Notes', revision.notes],
    ] as const) {
      doc.fontSize(12).text(heading);
      doc.fontSize(10).text(text(value));
      doc.moveDown(0.5);
    }

    doc.end();
  });
}
