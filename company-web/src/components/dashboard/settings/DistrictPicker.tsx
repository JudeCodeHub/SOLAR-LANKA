"use client";

import { MapPin, X } from "lucide-react";
import { useId, useState } from "react";

import { field, focus, Row } from "./shared";

const PROVINCES: { title: string; districts: string[] }[] = [
  { title: "Western", districts: ["Colombo", "Gampaha", "Kalutara"] },
  { title: "Central", districts: ["Kandy", "Matale", "Nuwara Eliya"] },
  { title: "Southern", districts: ["Galle", "Matara", "Hambantota"] },
  { title: "Northern", districts: ["Jaffna", "Kilinochchi", "Mannar", "Mullaitivu", "Vavuniya"] },
  { title: "Eastern", districts: ["Trincomalee", "Batticaloa", "Ampara"] },
  { title: "North Western", districts: ["Kurunegala", "Puttalam"] },
  { title: "North Central", districts: ["Anuradhapura", "Polonnaruwa"] },
  { title: "Uva", districts: ["Badulla", "Monaragala"] },
  { title: "Sabaragamuwa", districts: ["Ratnapura", "Kegalle"] },
];

/** Districts served: a search box with its list by province, and a tag for each one chosen. */
export function DistrictPicker({ selected, onChange }: { selected: string[]; onChange: (districts: string[]) => void }) {
  const inputId = useId();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const groups = PROVINCES.map((province) => ({
    ...province,
    districts: province.districts.filter((name) => !selected.includes(name) && name.toLowerCase().includes(query.trim().toLowerCase())),
  })).filter((province) => province.districts.length > 0);
  const matches = groups.flatMap((province) => province.districts);

  function add(name: string) {
    onChange([...selected, name]);
    setQuery("");
    setActive(0);
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") return setOpen(false);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      const next = active + (event.key === "ArrowDown" ? 1 : -1);
      const index = Math.max(0, Math.min(matches.length - 1, next));
      setActive(index);
      document.getElementById(`${listId}-${index}`)?.scrollIntoView({ block: "nearest" });
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (open && matches[active]) add(matches[active]);
    }
  }

  return (
    <Row title="Districts served" htmlFor={inputId} top>
      <div className="relative">
        <input
          id={inputId}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && matches[active] ? `${listId}-${active}` : undefined}
          autoComplete="off"
          placeholder="Search districts"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          className={field}
        />
        {open && (
          <div id={listId} role="listbox" className="absolute inset-x-0 top-full z-10 mt-1 max-h-60 overflow-y-auto rounded-md border border-gray-200 bg-white py-1 shadow-lg" data-no-scrollbar>
            {groups.map((province) => (
              <div key={province.title} role="group" aria-label={province.title}>
                <p className="px-3 pt-1.5 pb-0.5 text-[10px] font-semibold tracking-wider text-gray-400 uppercase">{province.title}</p>
                {province.districts.map((name) => {
                  const index = matches.indexOf(name);
                  return (
                    <div
                      key={name}
                      id={`${listId}-${index}`}
                      role="option"
                      aria-selected={index === active}
                      // Keeps the box in focus, so the list stays open for the next choice.
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => add(name)}
                      className={`flex cursor-pointer items-center gap-2 px-3 py-1 text-[13px] text-gray-900 ${index === active ? "bg-orange-50" : ""}`}
                    >
                      <MapPin aria-hidden className="h-3.5 w-3.5 shrink-0 text-orange-500" />
                      {name}
                    </div>
                  );
                })}
              </div>
            ))}
            {matches.length === 0 && <p className="px-3 py-1.5 text-xs text-gray-500">No matching districts</p>}
          </div>
        )}
      </div>
      {selected.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {selected.map((name) => (
            <li key={name} className="flex items-center gap-1 rounded-lg bg-[#fff0e0] py-1 pr-1 pl-2.5 text-xs font-semibold text-orange-900">
              {name}
              <button type="button" onClick={() => onChange(selected.filter((item) => item !== name))} aria-label={`Remove ${name}`} className={`rounded p-0.5 hover:bg-orange-200 ${focus}`}>
                <X aria-hidden className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Row>
  );
}
