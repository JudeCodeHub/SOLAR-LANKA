import { Upload } from "lucide-react";
import Image from "next/image";
import { useRef } from "react";

import type { StepProps } from "../types";

const inputClass =
  "w-full rounded-xl border border-gray-200 px-5 py-3.5 text-lg text-gray-900 outline-none transition-colors focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/20";

export function BasicInfoStep({ value, onChange }: StepProps) {
  const fileInput = useRef<HTMLInputElement>(null);

  function pickLogo(file: File | null) {
    if (value.logoPreviewUrl) URL.revokeObjectURL(value.logoPreviewUrl);
    onChange({
      logoFile: file,
      logoPreviewUrl: file ? URL.createObjectURL(file) : null,
    });
  }

  return (
    <div className="space-y-8">
      <div>
        <label htmlFor="name" className="mb-2.5 block text-lg font-medium text-gray-700">
          Company name
        </label>
        <input
          id="name"
          className={inputClass}
          placeholder="e.g. Ceylon Solar Works"
          value={value.name}
          onChange={(e) => onChange({ name: e.target.value })}
        />
      </div>

      <div>
        <span className="mb-2.5 block text-lg font-medium text-gray-700">Logo (optional)</span>
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-gray-300 text-gray-400 hover:border-brand-orange"
          >
            {value.logoPreviewUrl ? (
              <Image
                src={value.logoPreviewUrl}
                alt="Logo preview"
                width={64}
                height={64}
                className="h-full w-full object-cover"
                unoptimized
              />
            ) : (
              <Upload className="h-5 w-5" />
            )}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => pickLogo(e.target.files?.[0] ?? null)}
          />
          {value.logoFile && (
            <button
              type="button"
              onClick={() => pickLogo(null)}
              className="text-base text-gray-500 underline hover:text-gray-700"
            >
              Remove
            </button>
          )}
        </div>
      </div>

      <div>
        <label htmlFor="description" className="mb-2.5 block text-lg font-medium text-gray-700">
          Description (optional)
        </label>
        <textarea
          id="description"
          data-no-scrollbar
          rows={4}
          className={`${inputClass} resize-none`}
          placeholder="What does your company do, and what makes it stand out?"
          value={value.description}
          onChange={(e) => onChange({ description: e.target.value })}
        />
      </div>
    </div>
  );
}
