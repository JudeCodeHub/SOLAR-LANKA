"use client";

import { useState } from "react";

const PRESETS = ["14", "30", "60", "90"];
const segment =
  "border-r border-gray-300 px-3 py-1 text-[13px] font-semibold last:border-r-0 tall:px-4 tall:py-1.5";
const tone = (selected: boolean) => (selected ? "bg-gray-900 text-white" : "bg-white text-gray-700 hover:bg-gray-50");

export function ValidityPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [today] = useState(() => Date.now());
  const [typing, setTyping] = useState(false);
  const custom = typing || (value !== "" && !PRESETS.includes(value));
  const days = Number(value);
  const expires =
    Number.isInteger(days) && days >= 1 && days <= 90
      ? new Date(today + days * 86_400_000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
      : null;

  return (
    <div className="text-xs text-gray-500 tall:text-[13px]">
      Validity
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
        <div role="group" aria-label="Validity" className="flex overflow-hidden rounded-md border border-gray-300">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={!custom && value === preset}
              onClick={() => {
                setTyping(false);
                onChange(preset);
              }}
              className={`${segment} ${tone(!custom && value === preset)}`}
            >
              {preset} days
            </button>
          ))}
          {custom ? (
            <input
              autoFocus={typing}
              inputMode="numeric"
              value={value}
              maxLength={2}
              placeholder="Days"
              onChange={(e) => onChange(e.target.value)}
              aria-label="Custom validity in days"
              className="w-20 bg-orange-50 px-2 text-center text-[13px] font-semibold text-gray-900 focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setTyping(true);
                onChange("");
              }}
              className={`${segment} ${tone(false)}`}
            >
              Custom
            </button>
          )}
        </div>
        {expires && (
          <p>
            Expires <span className="font-semibold text-gray-900">{expires}</span>
          </p>
        )}
      </div>
    </div>
  );
}
