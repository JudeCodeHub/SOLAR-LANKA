"use client";

import { motion } from "motion/react";
import { useState } from "react";

import { BasicInfoStep } from "@/components/register-company/steps/BasicInfoStep";
import { ContactCredentialsStep } from "@/components/register-company/steps/ContactCredentialsStep";
import { CoverageStep } from "@/components/register-company/steps/CoverageStep";
import type { RegisterCompanyState } from "@/components/register-company/types";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import { ApiError } from "@/lib/api/client";
import { updateCompanyProfile, type Company } from "@/lib/api/companies";
import { uploadCompanyLogo } from "@/lib/api/logo-upload";
import { getAuthToken } from "@/lib/auth-client";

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

const SECTION_TITLE = "mb-4 text-base font-semibold text-gray-900";

// Each section settles in slightly after the one before it, same cadence
// as the register-company wizard's step transitions.
const SECTIONS = [
  { key: "basic", title: "Basic info", Step: BasicInfoStep },
  { key: "coverage", title: "Coverage & services", Step: CoverageStep },
  { key: "contact", title: "Contact & credentials", Step: ContactCredentialsStep },
] as const;

function ProfileEditor({ company, setCompany }: { company: Company; setCompany: (c: Company) => void }) {
  const [value, setValue] = useState<RegisterCompanyState>(() => stateFrom(company));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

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
          description: value.description.trim() || undefined,
          contactEmail: value.contactEmail.trim() || undefined,
          contactPhone: value.contactPhone.trim() || undefined,
          website: value.website.trim() || undefined,
          officeAddress: value.officeAddress.trim() || undefined,
          declaredCredentials: value.credentials
            .filter((c) => c.name.trim() && c.issuer.trim())
            .map((c) => ({ name: c.name.trim(), issuer: c.issuer.trim() })),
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
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">Company profile</h1>
        <p className="mt-1 text-sm text-gray-600">
          Shown on your public listing. Changes go live as soon as you save.
        </p>
      </div>

      {SECTIONS.map(({ key, title, Step }, i) => (
        <motion.section
          key={key}
          className="rounded-2xl border border-white bg-white/90 p-6 sm:p-8"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: i * 0.1 }}
        >
          <h2 className={SECTION_TITLE}>{title}</h2>
          <Step value={value} onChange={patch} />
        </motion.section>
      ))}

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={handleSave}
          disabled={!isValid(value) || saving}
          className="inline-flex items-center rounded-full px-6 py-2.5 text-sm font-semibold text-white transition-opacity disabled:opacity-40"
          style={{ backgroundColor: "var(--brand-orange)" }}
        >
          {saving ? "Saving..." : "Save changes"}
        </button>
        {saved && <span className="text-sm font-medium text-green-700">Saved</span>}
      </div>
    </div>
  );
}

export default function ProfilePage() {
  const { company, setCompany } = useDashboard();

  if (!company) return <p className="text-sm text-gray-500">Loading...</p>;

  return <ProfileEditor company={company} setCompany={setCompany} />;
}
