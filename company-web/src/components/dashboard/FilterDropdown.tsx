"use client";

import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import { useState } from "react";

export type FilterOption<T extends string> = { value: T; label: string; Icon: LucideIcon };

export function FilterDropdown<T extends string>({
  heading,
  options,
  value,
  onChange,
  className = "w-40",
}: {
  heading: string;
  options: readonly FilterOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.value === value)!;

  return (
    <div
      className={`relative ${className}`}
      // Closes once focus moves outside the button and its list.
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
        aria-label={`${heading}: ${current.label}`}
        // Safari does not focus a clicked button by itself, which the blur above relies on.
        onClick={(e) => {
          e.currentTarget.focus();
          setOpen(!open);
        }}
        className="flex w-full items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold text-gray-900 hover:bg-gray-50 focus:border-orange-400 focus:outline-none"
      >
        <current.Icon className="h-4 w-4 text-orange-500" />
        <span className="flex-1 truncate text-left">{current.label}</span>
        <ChevronDown className={`h-4 w-4 text-gray-400 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute inset-x-0 top-full z-10 mt-1 rounded-md border border-gray-200 bg-white py-1 shadow-lg">
          <p className="px-3 pt-1.5 pb-0.5 text-[10px] font-semibold tracking-wider text-gray-400 uppercase">{heading}</p>
          {options.map(({ value: option, label, Icon }) => (
            <button
              key={option}
              type="button"
              aria-pressed={option === value}
              onClick={(e) => {
                e.currentTarget.focus();
                onChange(option);
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-gray-900 hover:bg-orange-50 focus:bg-orange-50 focus:outline-none"
            >
              <Icon className="h-3.5 w-3.5 shrink-0 text-orange-500" />
              <span className="flex-1">{label}</span>
              {option === value && <Check className="h-3.5 w-3.5 text-gray-900" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
