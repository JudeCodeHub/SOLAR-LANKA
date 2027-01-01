import { Building2, Globe, Mail, MapPin, Phone } from "lucide-react";
import Image from "next/image";

import type { RegisterCompanyState } from "@/components/register-company/types";
import { SERVICES } from "@/lib/company-options";

/** The company as it is being typed, and what is still missing from it. */
export function ListingPreview({ value }: { value: RegisterCompanyState }) {
  // The same six things the Overview counts as a complete profile.
  const parts = [
    ["Logo", value.logoPreviewUrl],
    ["Description", value.description],
    ["Email", value.contactEmail],
    ["Phone", value.contactPhone],
    ["Website", value.website],
    ["Office address", value.officeAddress],
  ] as const;
  const missing = parts.filter(([, text]) => !text?.trim()).map(([name]) => name);
  const percent = Math.round(((parts.length - missing.length) / parts.length) * 100);
  const contacts = [
    { Icon: Mail, text: value.contactEmail },
    { Icon: Phone, text: value.contactPhone },
    { Icon: Globe, text: value.website },
    { Icon: MapPin, text: value.officeAddress },
  ].filter((item) => item.text.trim());

  return (
    <aside aria-label="Listing preview" className="flex flex-col gap-4 xl:sticky xl:top-24">
      <h2 className="text-sm font-semibold text-gray-900">Listing preview</h2>
      <div className="rounded-2xl bg-[#fdf6ec] p-4">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-white">
            {value.logoPreviewUrl ? <Image src={value.logoPreviewUrl} alt="" width={48} height={48} className="h-full w-full object-cover" unoptimized /> : <Building2 aria-hidden className="h-5 w-5 text-gray-400" />}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-gray-900">{value.name || "Company name"}</p>
            <p className="line-clamp-2 text-xs text-gray-600">{value.serviceDistricts.join(", ") || "No districts"}</p>
          </div>
        </div>
        {value.description.trim() && <p className="mt-3 line-clamp-4 text-[13px] break-words text-gray-700">{value.description}</p>}
        {value.services.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {SERVICES.filter((service) => value.services.includes(service.value)).map((service) => (
              <li key={service.value} className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-orange-800">
                {service.label}
              </li>
            ))}
          </ul>
        )}
        {contacts.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1.5 border-t border-[#eadfd3] pt-3 text-xs text-gray-700">
            {contacts.map(({ Icon, text }) => (
              <li key={text} className="flex items-center gap-2">
                <Icon aria-hidden className="h-3.5 w-3.5 shrink-0 text-gray-500" />
                <span className="truncate">{text}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <p className="text-sm font-semibold text-gray-900">Profile {percent}% complete</p>
        <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#f1e6d9]">
          <div className="h-full rounded-full bg-[var(--brand-orange)] transition-[width] duration-300" style={{ width: `${percent}%` }} />
        </div>
        {missing.length > 0 && <p className="mt-2 text-xs text-gray-600">Missing: {missing.join(", ")}</p>}
      </div>
    </aside>
  );
}
