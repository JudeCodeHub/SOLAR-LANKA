"use client";

import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import { useState } from "react";

export type PickerOption = { value: string; label: string; detail?: string; disabled?: boolean; Icon: LucideIcon };

/** A dropdown the width of its box, holding one value or, with `multiple`, several. */
export function Picker({
  label,
  heading,
  options,
  selected,
  onChange,
  multiple = false,
  placeholder = "Select",
}: {
  label: string;
  heading: string;
  options: PickerOption[];
  selected: string[];
  onChange: (selected: string[]) => void;
  multiple?: boolean;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const chosen = options.filter((option) => selected.includes(option.value));

  function pick(value: string) {
    if (!multiple) {
      onChange([value]);
      setOpen(false);
      return;
    }
    onChange(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);
  }

  return (
    <div className="text-xs text-gray-500">
      {label}
      <div
        className="relative mt-1"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
      >
        <button
          type="button"
          aria-expanded={open}
          aria-label={`${label}: ${chosen.map((option) => option.label).join(", ") || placeholder}`}
          // Safari does not focus a clicked button by itself, which the blur above relies on.
          onClick={(e) => {
            e.currentTarget.focus();
            setOpen(!open);
          }}
          className="flex w-full items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 hover:bg-gray-50 focus:border-orange-400 focus:outline-none"
        >
          <span className={`flex-1 truncate text-left ${chosen.length ? "" : "text-gray-400"}`}>{chosen.map((option) => option.label).join(", ") || placeholder}</span>
          <ChevronDown className={`h-4 w-4 shrink-0 text-gray-400 ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
        {open && (
          <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-md border border-gray-200 bg-white py-1 shadow-lg" data-no-scrollbar>
            <p className="px-3 pt-1.5 pb-0.5 text-[10px] font-semibold tracking-wider text-gray-400 uppercase">{heading}</p>
            {options.length === 0 && <p className="px-3 py-1.5 text-xs text-gray-500">None available</p>}
            {options.map(({ value, label: name, detail, disabled, Icon }) => (
              <button
                key={value}
                type="button"
                // What is already chosen can always be taken off again.
                disabled={disabled && !selected.includes(value)}
                aria-pressed={selected.includes(value)}
                onClick={(e) => {
                  e.currentTarget.focus();
                  pick(value);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-gray-900 hover:bg-orange-50 focus:bg-orange-50 focus:outline-none disabled:text-gray-400 disabled:hover:bg-transparent"
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-orange-500" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{name}</span>
                {detail && <span className="text-gray-500">{detail}</span>}
                {selected.includes(value) && <Check className="h-3.5 w-3.5" aria-hidden />}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
