import { DISTRICTS, SERVICES } from "@/lib/company-options";

import type { StepProps } from "../types";

function chipClass(active: boolean) {
  return active
    ? "rounded-full border border-transparent px-3 py-1.5 text-lg font-medium text-white"
    : "rounded-full border border-gray-200 px-3 py-1.5 text-lg text-gray-600 hover:border-[var(--brand-orange)] hover:text-gray-900";
}

function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export function CoverageStep({ value, onChange }: StepProps) {
  return (
    <div className="space-y-9">
      <div>
        <span className="mb-3 block text-lg font-medium text-gray-700">
          Which districts do you serve?
        </span>
        <div className="flex flex-wrap gap-2">
          {DISTRICTS.map((district) => {
            const active = value.serviceDistricts.includes(district);
            return (
              <button
                key={district}
                type="button"
                className={chipClass(active)}
                style={active ? { backgroundColor: "var(--brand-orange)" } : undefined}
                onClick={() =>
                  onChange({ serviceDistricts: toggle(value.serviceDistricts, district) })
                }
              >
                {district}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <span className="mb-3 block text-lg font-medium text-gray-700">
          Which services do you offer?
        </span>
        <div className="flex flex-wrap gap-2">
          {SERVICES.map((service) => {
            const active = value.services.includes(service.value);
            return (
              <button
                key={service.value}
                type="button"
                className={chipClass(active)}
                style={active ? { backgroundColor: "var(--brand-orange)" } : undefined}
                onClick={() => onChange({ services: toggle(value.services, service.value) })}
              >
                {service.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
