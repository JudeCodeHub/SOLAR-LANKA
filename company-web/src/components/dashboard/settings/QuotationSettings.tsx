"use client";

import { useCallback, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { ApiError } from "@/lib/api/client";
import { readQuotationDefaults, saveQuotationDefaults, type QuotationDefaults } from "@/lib/api/settings";
import { getAuthToken } from "@/lib/auth-client";

import { actions, field, Group, Pending, Row, save } from "./shared";
import { useSaved } from "./useSaved";

const FIELDS = [
  { key: "warrantyTerms", title: "Standard warranty" },
  { key: "exclusions", title: "Standard exclusions" },
] as const;

function DefaultsForm({ companyId, saved, onSaved }: { companyId: string; saved: QuotationDefaults; onSaved: (value: QuotationDefaults) => void }) {
  const [form, setForm] = useState(() => ({ warrantyTerms: saved.warrantyTerms ?? "", exclusions: saved.exclusions ?? "" }));
  const [busy, setBusy] = useState(false);
  const changed = FIELDS.some(({ key }) => form[key].trim() !== (saved[key] ?? ""));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      onSaved(await saveQuotationDefaults(companyId, form, getAuthToken()));
      toast.success("Quotation defaults saved");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Quotation defaults could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)}>
      {FIELDS.map(({ key, title }) => (
        <Row key={key} title={title} htmlFor={key} top>
          <textarea id={key} rows={4} maxLength={2000} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className={`${field} resize-y`} data-no-scrollbar />
        </Row>
      ))}
      <div className={actions}>
        <button type="submit" disabled={busy || !changed} className={save}>
          Save
        </button>
      </div>
    </form>
  );
}

function Loaded({ companyId }: { companyId: string }) {
  const read = useCallback(() => readQuotationDefaults(companyId, getAuthToken()), [companyId]);
  const { value, setValue, error, retry } = useSaved(read);
  return value ? <DefaultsForm companyId={companyId} saved={value} onSaved={setValue} /> : <Pending error={error} retry={retry} />;
}

export function QuotationSettings() {
  const { company } = useDashboard();
  return (
    <div className="py-7">
      <Group title="Quotation defaults">{company ? <Loaded companyId={company.id} /> : <p className="text-sm text-gray-600">Loading</p>}</Group>
    </div>
  );
}
