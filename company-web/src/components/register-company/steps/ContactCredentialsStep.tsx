import type { StepProps } from "../types";

const inputClass =
  "w-full rounded-xl border border-gray-200 px-5 py-3.5 text-lg text-gray-900 outline-none transition-colors focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/20";

export function ContactCredentialsStep({ value, onChange }: StepProps) {
  function updateCredential(index: number, patch: Partial<{ name: string; issuer: string }>) {
    const credentials = value.credentials.map((c, i) => (i === index ? { ...c, ...patch } : c));
    onChange({ credentials });
  }

  function addCredential() {
    onChange({ credentials: [...value.credentials, { name: "", issuer: "" }] });
  }

  function removeCredential(index: number) {
    onChange({ credentials: value.credentials.filter((_, i) => i !== index) });
  }

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="contactEmail" className="mb-2.5 block text-lg font-medium text-gray-700">
            Contact email (optional)
          </label>
          <input
            id="contactEmail"
            type="email"
            className={inputClass}
            placeholder="hello@yourcompany.lk"
            value={value.contactEmail}
            onChange={(e) => onChange({ contactEmail: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor="contactPhone" className="mb-2.5 block text-lg font-medium text-gray-700">
            Contact phone (optional)
          </label>
          <input
            id="contactPhone"
            type="tel"
            className={inputClass}
            placeholder="+94 77 123 4567"
            value={value.contactPhone}
            onChange={(e) => onChange({ contactPhone: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor="website" className="mb-2.5 block text-lg font-medium text-gray-700">
            Website (optional)
          </label>
          <input
            id="website"
            type="url"
            className={inputClass}
            placeholder="https://yourcompany.lk"
            value={value.website}
            onChange={(e) => onChange({ website: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor="officeAddress" className="mb-2.5 block text-lg font-medium text-gray-700">
            Office address (optional)
          </label>
          <input
            id="officeAddress"
            className={inputClass}
            placeholder="123 Galle Road, Colombo"
            value={value.officeAddress}
            onChange={(e) => onChange({ officeAddress: e.target.value })}
          />
        </div>
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <span className="text-lg font-medium text-gray-700">Credentials (optional)</span>
          <button
            type="button"
            onClick={addCredential}
            className="text-base font-medium text-[var(--brand-orange)] hover:underline"
          >
            + Add credential
          </button>
        </div>
        <div className="space-y-3">
          {value.credentials.map((credential, index) => (
            <div key={index} className="flex gap-3">
              <input
                className={inputClass}
                placeholder="e.g. Business Registration Number"
                value={credential.name}
                onChange={(e) => updateCredential(index, { name: e.target.value })}
              />
              <input
                className={inputClass}
                placeholder="Issued by"
                value={credential.issuer}
                onChange={(e) => updateCredential(index, { issuer: e.target.value })}
              />
              <button
                type="button"
                onClick={() => removeCredential(index)}
                className="shrink-0 px-2 text-lg text-gray-400 hover:text-gray-700"
                aria-label="Remove credential"
              >
                ✕
              </button>
            </div>
          ))}
          {value.credentials.length === 0 && (
            <p className="text-base text-gray-400">
              Add a registration number or certification companies can review.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
