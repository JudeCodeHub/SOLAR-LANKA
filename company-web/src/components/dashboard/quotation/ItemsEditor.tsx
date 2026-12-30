"use client";

import { Minus, Plus, Search, SunMedium, Trash2, Zap } from "lucide-react";
import { useId, useState } from "react";

import type { Product } from "@/lib/api/products";

import { emptyLine, type LineForm } from "./quotation-draft";

const input =
  "w-full rounded-md border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-100";
const row =
  "grid grid-cols-[minmax(0,1fr)_6rem_6.5rem_5.5rem_1.75rem] items-center gap-2 tall:grid-cols-[minmax(0,1fr)_6.5rem_7.5rem_6rem_2rem] tall:gap-3";

const productName = (p: Product) => `${p.brand} ${p.model}`;
const groups = [
  { kind: "panel", title: "Panels", Icon: SunMedium },
  { kind: "inverter", title: "Inverters", Icon: Zap },
] as const;

/** Grouped digits when at rest, the raw number while being typed. */
function PriceInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [focused, setFocused] = useState(false);
  const shown = !focused && value && !Number.isNaN(Number(value)) ? Number(value).toLocaleString("en-US") : value;
  return (
    <input
      inputMode="decimal"
      value={shown}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onChange={(e) => onChange(e.target.value.replace(/,/g, ""))}
      aria-label="Unit price (LKR)"
      className={`${input} px-2.5 py-1 text-right text-[13px] tabular-nums tall:py-1 tall:text-sm`}
    />
  );
}

export function ItemsEditor({
  lines,
  lineTotals,
  products,
  onChange,
}: {
  lines: LineForm[];
  lineTotals: number[];
  products: Product[];
  onChange: (lines: LineForm[]) => void;
}) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const needle = query.trim().toLowerCase();
  const matches = groups.flatMap((group) =>
    products.filter((p) => p.kind === group.kind && productName(p).toLowerCase().includes(needle)),
  );
  const setLine = (index: number, patch: Partial<LineForm>) =>
    onChange(lines.map((l, i) => (i === index ? { ...l, ...patch } : l)));

  function choose(index: number) {
    const product = matches[index];
    if (product) {
      const existing = lines.findIndex((l) => l.productId === product.id);
      if (existing >= 0) {
        setLine(existing, { quantity: String((Number(lines[existing].quantity) || 0) + 1) });
      } else {
        onChange([
          ...lines,
          {
            kind: "equipment",
            productId: product.id,
            description: productName(product),
            quantity: "1",
            unitPrice: product.indicativePrice ? String(Number(product.indicativePrice)) : "",
          },
        ]);
      }
    } else {
      return;
    }
    setQuery("");
    setActive(0);
    setOpen(false);
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => (matches.length ? (current + step + matches.length) % matches.length : 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(active);
    } else if (event.key === "Escape") {
      // Close the list only, not the whole editor.
      event.preventDefault();
      setOpen(false);
    }
  }

  const option = (index: number) =>
    ({
      id: `${listId}-${index}`,
      role: "option",
      "aria-selected": active === index,
      // Runs before the input's blur, so the list is still there to be clicked.
      onMouseDown: (e: React.MouseEvent) => {
        e.preventDefault();
        choose(index);
      },
      onMouseEnter: () => setActive(index),
      className: `flex cursor-pointer items-center gap-2 px-3 py-1.5 text-xs ${active === index ? "bg-orange-50" : ""}`,
    }) as const;

  return (
    <div className="flex flex-col gap-2 tall:gap-3">
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => onChange([...lines, emptyLine()])}
          className="flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1 text-[13px] font-semibold text-gray-700 hover:bg-gray-50"
        >
          <Plus className="h-3.5 w-3.5" /> Add charge
        </button>
        <div className="relative w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-activedescendant={open && matches.length ? `${listId}-${active}` : undefined}
            aria-label="Search products"
            value={query}
            placeholder="Search products"
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={onKeyDown}
            className={`${input} py-1 pr-2 pl-8 text-[13px]`}
          />
          {open && (
            <div
              id={listId}
              role="listbox"
              className="absolute inset-x-0 top-full z-10 mt-1 max-h-60 overflow-y-auto rounded-md border border-gray-200 bg-white py-1 shadow-lg"
            >
              {groups.map(({ kind, title, Icon }) => {
                const found = matches.filter((p) => p.kind === kind);
                if (found.length === 0) return null;
                return (
                  <div key={kind} role="group" aria-label={title}>
                    <p className="px-3 pt-1.5 pb-0.5 text-[10px] font-semibold tracking-wider text-gray-400 uppercase">{title}</p>
                    {found.map((product) => (
                      <div key={product.id} {...option(matches.indexOf(product))}>
                        <Icon className="h-3.5 w-3.5 shrink-0 text-orange-500" />
                        <span className="min-w-0 flex-1 truncate font-medium text-gray-900">{productName(product)}</span>
                        {product.indicativePrice && (
                          <span className="tabular-nums text-gray-500">{Number(product.indicativePrice).toLocaleString("en-US")}</span>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })}
              {matches.length === 0 && (
                <p className="px-3 py-1.5 text-xs text-gray-500">{products.length ? "No matching products" : "No products listed"}</p>
              )}
            </div>
          )}
        </div>
      </div>

      {lines.length === 0 ? (
        <p className="rounded-md border border-gray-200 bg-gray-50 py-5 text-center text-[13px] text-gray-500 tall:py-5 tall:text-[13px]">
          No items added
        </p>
      ) : (
        <div>
          <div className={`${row} border-b border-gray-200 pb-1 text-[11px] font-medium text-gray-500 tall:text-[13px]`} aria-hidden="true">
            <span>Item</span>
            <span className="text-center">Quantity</span>
            <span className="text-right">Unit price (LKR)</span>
            <span className="text-right">Amount</span>
          </div>
          {lines.map((line, index) => {
            const quantity = Number(line.quantity) || 0;
            const stepper = "flex w-7 shrink-0 items-center justify-center text-gray-600 hover:bg-gray-100 disabled:opacity-30 tall:w-9";
            return (
              <div key={index} className={`${row} border-b border-gray-100 py-1.5 tall:py-1.5`}>
                <input
                  value={line.description}
                  onChange={(e) => setLine(index, { description: e.target.value })}
                  maxLength={500}
                  aria-label="Item description"
                  placeholder="Charge description"
                  // A newly added charge is ready for typing.
                  autoFocus={!line.description}
                  className={`min-w-0 rounded-md border bg-transparent px-2 py-1 text-[13px] font-medium text-gray-900 placeholder:text-gray-400 hover:border-gray-300 focus:border-orange-500 focus:outline-none tall:text-sm ${line.description ? "border-transparent" : "border-gray-300"}`}
                />
                <div className="flex overflow-hidden rounded-md border border-gray-300 bg-white">
                  <button type="button" disabled={quantity <= 1} onClick={() => setLine(index, { quantity: String(quantity - 1) })} aria-label="Decrease quantity" className={stepper}>
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <input
                    inputMode="decimal"
                    value={line.quantity}
                    onChange={(e) => setLine(index, { quantity: e.target.value })}
                    aria-label="Quantity"
                    className="w-full min-w-0 border-x border-gray-300 py-1 text-center text-[13px] tabular-nums focus:outline-none tall:py-1 tall:text-sm"
                  />
                  <button type="button" onClick={() => setLine(index, { quantity: String(quantity + 1) })} aria-label="Increase quantity" className={stepper}>
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <PriceInput value={line.unitPrice} onChange={(unitPrice) => setLine(index, { unitPrice })} />
                <span className="truncate text-right text-[13px] font-semibold tabular-nums text-gray-900 tall:text-sm">
                  {lineTotals[index].toLocaleString("en-US")}
                </span>
                <button type="button" onClick={() => onChange(lines.filter((_, i) => i !== index))} aria-label="Remove item" className="rounded-md p-1 text-gray-400 hover:bg-red-50 hover:text-red-600 tall:p-1.5">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
