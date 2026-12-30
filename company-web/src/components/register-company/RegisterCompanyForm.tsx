"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ApiError } from "@/lib/api/client";
import { createCompany, submitCompany } from "@/lib/api/companies";
import { uploadCompanyLogo } from "@/lib/api/logo-upload";
import { getAuthToken } from "@/lib/auth-client";

import { StepBackground } from "./StepBackground";
import { BasicInfoStep } from "./steps/BasicInfoStep";
import { CoverageStep } from "./steps/CoverageStep";
import { ContactCredentialsStep } from "./steps/ContactCredentialsStep";
import { INITIAL_STATE, type RegisterCompanyState } from "./types";

const STEPS = [
  { title: "Basic info", component: BasicInfoStep },
  { title: "Coverage & services", component: CoverageStep },
  { title: "Contact & credentials", component: ContactCredentialsStep },
];

// Each step enters differently, so the wizard doesn't feel like one repeated animation.
const STEP_VARIANTS = [
  {
    initial: { opacity: 0, x: 48 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -48 },
  },
  {
    initial: { opacity: 0, y: 48 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -48 },
  },
  {
    initial: { opacity: 0, scale: 0.94 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 1.04 },
  },
];

function isStepValid(step: number, value: RegisterCompanyState) {
  if (step === 0) return value.name.trim().length > 0;
  if (step === 1) return value.serviceDistricts.length > 0 && value.services.length > 0;
  return true;
}

export function RegisterCompanyForm() {
  const [step, setStep] = useState(0);
  const [value, setValue] = useState<RegisterCompanyState>(INITIAL_STATE);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  function patch(update: Partial<RegisterCompanyState>) {
    setValue((prev) => ({ ...prev, ...update }));
  }

  async function handleSubmit() {
    setSubmitting(true);
    setError(null);
    try {
      const token = getAuthToken();
      const company = await createCompany(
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
        try {
          await uploadCompanyLogo(company.id, value.logoFile, token);
        } catch {
          // Non-fatal: the draft exists; logo can be retried from the dashboard later.
        }
      }

      try {
        await submitCompany(company.id, token);
      } catch {
        // Non-fatal: the draft exists and can still be submitted from the dashboard.
      }

      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The request could not be completed. Please try again.");
      setSubmitting(false);
    }
  }

  function next() {
    if (step < STEPS.length - 1) setStep((s) => s + 1);
    else void handleSubmit();
  }

  function back() {
    if (step > 0) setStep((s) => s - 1);
  }

  const StepComponent = STEPS[step].component;

  return (
    <div className="relative mx-auto w-full max-w-4xl">
      <StepBackground step={step} />

      <div
        data-no-scrollbar
        className="relative z-10 max-h-[50rem] w-full overflow-y-auto rounded-3xl border border-amber-200 bg-white/90 p-10 shadow-sm backdrop-blur-sm sm:p-14"
      >
        <div className="mb-10">
          <div className="mb-3 flex justify-between">
            {STEPS.map((s, index) => (
              <span
                key={s.title}
                className={`text-base font-medium ${
                  index === step ? "text-[var(--brand-orange)]" : "text-gray-400"
                }`}
              >
                {s.title}
              </span>
            ))}
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${((step + 1) / STEPS.length) * 100}%`,
                backgroundColor: "var(--brand-orange)",
              }}
            />
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={STEP_VARIANTS[step].initial}
            animate={STEP_VARIANTS[step].animate}
            exit={STEP_VARIANTS[step].exit}
            transition={{ duration: 0.3 }}
          >
            <StepComponent value={value} onChange={patch} />
          </motion.div>
        </AnimatePresence>

        {error && <p className="mt-5 text-lg text-red-600">{error}</p>}

        <div className="mt-10 flex justify-between">
          <button
            type="button"
            onClick={back}
            disabled={step === 0 || submitting}
            className="rounded-full px-6 py-3 text-lg font-medium text-gray-500 disabled:opacity-0"
          >
            Back
          </button>
          <button
            type="button"
            onClick={next}
            disabled={!isStepValid(step, value) || submitting}
            className="rounded-full px-8 py-3.5 text-lg font-medium text-white transition-opacity disabled:opacity-40"
            style={{ backgroundColor: "var(--brand-orange)" }}
          >
            {submitting ? "Submitting..." : step === STEPS.length - 1 ? "Submit" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
