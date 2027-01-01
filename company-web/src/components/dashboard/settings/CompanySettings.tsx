"use client";

import { Building2, Check, Lock, Plus, X } from "lucide-react";
import Image from "next/image";
import { useState, type FormEvent } from "react";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import type { RegisterCompanyState } from "@/components/register-company/types";
import { ApiError } from "@/lib/api/client";
import { updateCompanyProfile, type Company } from "@/lib/api/companies";
import { uploadCompanyLogo } from "@/lib/api/logo-upload";
import { getAuthToken } from "@/lib/auth-client";
import { SERVICES } from "@/lib/company-options";

import { DistrictPicker } from "./DistrictPicker";
import { ListingPreview } from "./ListingPreview";
import { actions, field, focus, Group, Row, save } from "./shared";

function stateFrom(company: Company): RegisterCompanyState {
  return {
    name: company.name,
    logoFile: null,
    logoPreviewUrl: company.logo?.url ?? null,
    description: company.description ?? "",
    serviceDistricts: company.serviceDistricts,
    services: company.services,
    contactEmail: company.contactEmail ?? "",
    contactPhone: company.contactPhone ?? "",
    website: company.website ?? "",
    officeAddress: company.officeAddress ?? "",
    credentials: company.declaredCredentials.map((c) => ({ name: c.name, issuer: c.issuer })),
  };
}

function isValid(value: RegisterCompanyState) {
  return value.name.trim().length > 0 && value.serviceDistricts.length > 0 && value.services.length > 0;
}

const CONTACTS = [
  { key: "contactEmail", title: "Contact email", type: "email", hint: "hello@yourcompany.lk" },
  { key: "contactPhone", title: "Contact phone", type: "tel", hint: "+94 77 123 4567" },
  { key: "website", title: "Website", type: "url", hint: "https://yourcompany.lk" },
  { key: "officeAddress", title: "Office address", type: "text", hint: "123 Galle Road, Colombo" },
] as const;

function CompanyForm({ company, setCompany }: { company: Company; setCompany: (c: Company) => void }) {
  const [value, setValue] = useState<RegisterCompanyState>(() => stateFrom(company));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const approved = company.publicationStatus === "approved";

  function patch(update: Partial<RegisterCompanyState>) {
    setSaved(false);
    setValue((prev) => ({ ...prev, ...update }));
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const token = getAuthToken();
      const updated = await updateCompanyProfile(
        company.id,
        {
          name: value.name.trim(),
          serviceDistricts: value.serviceDistricts,
          services: value.services,
          description: value.description.trim() || null,
          contactEmail: value.contactEmail.trim() || null,
          contactPhone: value.contactPhone.trim() || null,
          website: value.website.trim() || null,
          officeAddress: value.officeAddress.trim() || null,
          // Locked once approved, so left out.
          declaredCredentials: approved ? undefined : value.credentials.filter((c) => c.name.trim() && c.issuer.trim()).map((c) => ({ name: c.name.trim(), issuer: c.issuer.trim() })),
        },
        token,
      );

      if (value.logoFile) {
        await uploadCompanyLogo(company.id, value.logoFile, token);
      }

      setCompany({ ...updated, logo: value.logoFile ? updated.logo : company.logo });
      setValue((prev) => ({ ...prev, logoFile: null }));
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The request could not be completed. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function pickLogo(file: File | null) {
    if (value.logoFile && value.logoPreviewUrl) URL.revokeObjectURL(value.logoPreviewUrl);
    patch({ logoFile: file, logoPreviewUrl: file ? URL.createObjectURL(file) : (company.logo?.url ?? null) });
  }

  const credential = (index: number, change: Partial<{ name: string; issuer: string }>) => patch({ credentials: value.credentials.map((item, i) => (i === index ? { ...item, ...change } : item)) });

  function submit(event: FormEvent) {
    event.preventDefault();
    void handleSave();
  }

  return (
    <div className="grid grid-cols-1 items-start gap-8 py-7 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-10">
      <form onSubmit={submit} className="flex min-w-0 flex-col gap-6">
        <Group title="Basic information">
          <Row title="Logo">
          <div className="flex items-center gap-4">
            <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#fff5ea]">
              {value.logoPreviewUrl ? <Image src={value.logoPreviewUrl} alt="" width={56} height={56} className="h-full w-full object-cover" unoptimized /> : <Building2 aria-hidden className="h-6 w-6 text-gray-400" />}
            </span>
            <label className="cursor-pointer rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-800 hover:bg-gray-50 focus-within:outline-2 focus-within:outline-[var(--brand-orange)]">
              {value.logoPreviewUrl ? "Change logo" : "Upload logo"}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => pickLogo(e.target.files?.[0] ?? null)} />
            </label>
            {value.logoFile && (
              <button type="button" onClick={() => pickLogo(null)} className={`text-sm font-semibold text-gray-600 hover:underline ${focus}`}>
                Undo
              </button>
            )}
          </div>
          </Row>
          <Row title="Company name" htmlFor="company-name">
            <div className="relative">
              <input id="company-name" required maxLength={255} value={value.name} disabled={approved} onChange={(e) => patch({ name: e.target.value })} className={`${field} ${approved ? "pr-9" : ""}`} />
              {approved && <Lock role="img" aria-label="Locked after approval" className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-gray-400" />}
            </div>
          </Row>
          <Row title="Description" htmlFor="company-description" top>
            <textarea id="company-description" rows={3} value={value.description} onChange={(e) => patch({ description: e.target.value })} className={`${field} resize-y`} data-no-scrollbar />
          </Row>
        </Group>

        <Group title="Coverage and services">
          <DistrictPicker selected={value.serviceDistricts} onChange={(serviceDistricts) => patch({ serviceDistricts })} />
          <Row title="Services offered" top>
            <div role="group" aria-label="Services offered" className="flex flex-wrap gap-2">
              {SERVICES.map((service) => {
                const on = value.services.includes(service.value);
                return (
                  <button
                    key={service.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => patch({ services: on ? value.services.filter((item) => item !== service.value) : [...value.services, service.value] })}
                    className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold transition-colors ${on ? "border-[var(--brand-orange)] bg-[#fff0e0] text-orange-900" : "border-gray-300 text-gray-700 hover:bg-gray-50"} ${focus}`}
                  >
                    {on && <Check aria-hidden className="h-3.5 w-3.5" />}
                    {service.label}
                  </button>
                );
              })}
            </div>
          </Row>
        </Group>

        <Group title="Contact">
          {CONTACTS.map(({ key, title, type, hint }) => (
            <Row key={key} title={title} htmlFor={key}>
              <input id={key} type={type} placeholder={hint} value={value[key]} onChange={(e) => patch({ [key]: e.target.value })} className={field} />
            </Row>
          ))}
        </Group>

        <Group title="Credentials">
          {approved && value.credentials.length === 0 && <p className="pt-2 text-sm text-gray-600">No credentials</p>}
          <div className="flex flex-col gap-2 pt-2 sm:max-w-[36.5rem]">
          {value.credentials.map((item, index) => (
            <div key={index} className="flex items-start gap-2">
              <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
              <input aria-label="Credential" placeholder="Business registration number" value={item.name} disabled={approved} onChange={(e) => credential(index, { name: e.target.value })} className={field} />
              <input aria-label="Issued by" placeholder="Issued by" value={item.issuer} disabled={approved} onChange={(e) => credential(index, { issuer: e.target.value })} className={field} />
              </div>
              {approved ? <Lock role="img" aria-label="Locked after approval" className="mt-2.5 h-4 w-4 shrink-0 text-gray-400" /> : <button type="button" aria-label="Remove credential" onClick={() => patch({ credentials: value.credentials.filter((_, i) => i !== index) })} className={`mt-1 shrink-0 rounded-md p-1.5 text-gray-500 hover:bg-orange-50 hover:text-orange-700 ${focus}`}>
                <X aria-hidden className="h-4 w-4" />
              </button>}
            </div>
          ))}
          {!approved && (
            <button type="button" onClick={() => patch({ credentials: [...value.credentials, { name: "", issuer: "" }] })} className={`flex w-fit items-center gap-1.5 text-sm font-semibold text-orange-700 hover:underline ${focus}`}>
              <Plus aria-hidden className="h-4 w-4" />
              Add credential
            </button>
          )}
          </div>
        </Group>

        <div className={actions}>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          {saved && (
            <span role="status" className="text-sm font-medium text-green-700">
              Saved
            </span>
          )}
          <button type="submit" disabled={!isValid(value) || saving} className={save}>
            {saving ? "Saving" : "Save changes"}
          </button>
        </div>
      </form>
      <ListingPreview value={value} />
    </div>
  );
}

export function CompanySettings() {
  const { company, setCompany } = useDashboard();
  if (!company) return <p className="text-sm text-gray-600">Loading</p>;
  return <CompanyForm key={company.id} company={company} setCompany={setCompany} />;
}
