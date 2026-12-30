import type { CurrentQuotation, DraftTermsInput, QuotationTerms } from "@/lib/api/quotations";

export type LineForm = {
  kind: "equipment" | "charge";
  productId: string | null;
  description: string;
  quantity: string;
  unitPrice: string;
};

export type DraftForm = {
  lines: LineForm[];
  discountKind: QuotationTerms["discountKind"];
  discountValue: string;
  taxRatePercent: string;
  capacityKwp: string;
  warrantyTerms: string;
  exclusions: string;
  validityDays: string;
  notes: string;
  advancePercent: string;
};

export const emptyLine = (): LineForm => ({
  kind: "charge",
  productId: null,
  description: "",
  quantity: "1",
  unitPrice: "",
});

const plain = (value: string | null) => (value === null || Number(value) === 0 ? "" : String(Number(value)));

export function toForm({ terms }: CurrentQuotation): DraftForm {
  return {
    lines: terms.lines.map((l) => ({
      kind: l.kind,
      productId: l.productId,
      description: l.description,
      quantity: String(Number(l.quantity)),
      unitPrice: String(Number(l.unitPrice)),
    })),
    discountKind: terms.discountKind,
    discountValue: plain(terms.discountValue),
    taxRatePercent: plain(terms.taxRatePercent),
    capacityKwp: plain(terms.capacityKwp),
    warrantyTerms: terms.warrantyTerms ?? "",
    exclusions: terms.exclusions ?? "",
    validityDays: terms.validityDays ? String(terms.validityDays) : "",
    notes: terms.notes ?? "",
    advancePercent: terms.advancePercent === null ? "50" : String(Number(terms.advancePercent)),
  };
}

const round = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100;

/** Preview only; the server recalculates the authoritative totals on save. */
export function totals(form: DraftForm) {
  const lineTotals = form.lines.map((l) => round((Number(l.quantity) || 0) * (Number(l.unitPrice) || 0)));
  const subtotal = round(lineTotals.reduce((sum, value) => sum + value, 0));
  const value = Number(form.discountValue) || 0;
  const discount =
    form.discountKind === "fixed" ? value : form.discountKind === "percent" ? round((subtotal * value) / 100) : 0;
  const tax = round(((subtotal - discount) * (Number(form.taxRatePercent) || 0)) / 100);
  return { lineTotals, subtotal, discount, tax, total: round(subtotal - discount + tax) };
}

export function toInput(form: DraftForm): { input: DraftTermsInput } | { problem: string } {
  const value = form.discountKind === "none" ? 0 : Number(form.discountValue || 0);
  const tax = Number(form.taxRatePercent || 0);
  const capacity = form.capacityKwp ? Number(form.capacityKwp) : null;
  const validity = form.validityDays ? Number(form.validityDays) : null;

  if (form.lines.some((l) => !l.description.trim())) return { problem: "Item description required" };
  if (form.lines.some((l) => !(Number(l.quantity) > 0))) return { problem: "Invalid quantity" };
  if (form.lines.some((l) => !(Number(l.unitPrice || 0) >= 0))) return { problem: "Invalid unit price" };
  if (!(value >= 0) || (form.discountKind === "percent" && value > 100)) return { problem: "Invalid discount" };
  if (form.discountKind === "fixed" && value > totals(form).subtotal) return { problem: "Discount exceeds subtotal" };
  if (!(tax >= 0 && tax <= 100)) return { problem: "Invalid tax rate" };
  const advance = Number(form.advancePercent);
  if (!form.advancePercent.trim() || !(advance >= 0 && advance <= 100)) return { problem: "Invalid advance" };
  if (capacity !== null && !(capacity > 0)) return { problem: "Invalid system size" };
  if (validity !== null && !(Number.isInteger(validity) && validity >= 1 && validity <= 90)) {
    return { problem: "Validity must be 1 to 90 days" };
  }

  return {
    input: {
      lines: form.lines.map((l) => ({
        kind: l.kind,
        productId: l.productId,
        description: l.description.trim(),
        quantity: Number(l.quantity),
        unitPrice: Number(l.unitPrice || 0),
      })),
      discountKind: value === 0 ? "none" : form.discountKind,
      discountValue: value,
      taxRatePercent: tax,
      capacityKwp: capacity,
      warrantyTerms: form.warrantyTerms.trim() || null,
      exclusions: form.exclusions.trim() || null,
      validityDays: validity,
      notes: form.notes.trim() || null,
      advancePercent: advance,
    },
  };
}

export function missingForIssue(form: DraftForm) {
  return [
    form.lines.length === 0 && "Item",
    !form.capacityKwp && "System size",
    !form.warrantyTerms.trim() && "Warranty",
    !form.exclusions.trim() && "Exclusions",
    !form.validityDays && "Validity",
  ].filter(Boolean) as string[];
}

export function formatLkr(amount: number | string | null) {
  if (amount === null) return "—";
  return Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
