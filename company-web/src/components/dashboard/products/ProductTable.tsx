"use client";

import Image from "next/image";
import Link from "next/link";
import { Archive, ArrowDown, ArrowUp, ImageIcon, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";

import type { Product } from "@/lib/api/products";

import { photosOf } from "./product-files";

const KIND = { panel: "Solar panel", inverter: "Inverter" } as const;

const action = "flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-semibold text-gray-600 hover:bg-gray-100";

/** A panel is compared by wattage, an inverter by capacity. Both are returned in watts for sorting. */
function rating({ panel, inverter }: Product) {
  if (panel?.wattageW) return { text: `${Number(panel.wattageW)} W`, watts: Number(panel.wattageW) };
  if (inverter?.capacityKw) return { text: `${Number(inverter.capacityKw)} kW`, watts: Number(inverter.capacityKw) * 1000 };
  return null;
}

/** What staff still need to attend to before a listing is complete. */
function statusOf(product: Product) {
  if (product.isArchived) return { label: "Archived", tone: "text-gray-500" };
  const missing = [
    photosOf(product).length === 0 && "photos",
    !product.indicativePrice && "price",
    !rating(product) && "rating",
  ].filter(Boolean);
  if (missing.length > 0) return { label: `No ${missing.join(", ")}`, tone: "text-red-700" };
  if (product.isDemoPrice) return { label: "Provisional price", tone: "text-gray-600" };
  return { label: "Complete", tone: "text-green-700" };
}

const COLUMNS = [
  { key: "name", width: "w-[30%]", label: "Product", value: (p: Product) => `${p.brand} ${p.model}`.toLowerCase() },
  { key: "kind", width: "w-[18%]", label: "Type", value: (p: Product) => KIND[p.kind] },
  { key: "rating", width: "w-[14%]", label: "Rating", value: (p: Product) => rating(p)?.watts ?? 0 },
  { key: "price", width: "w-[18%]", label: "Price (LKR)", value: (p: Product) => Number(p.indicativePrice ?? 0) },
  { key: "status", width: "w-[20%]", label: "Status", value: (p: Product) => statusOf(p).label },
] as const;

type Sort = { key: (typeof COLUMNS)[number]["key"]; ascending: boolean };

export function ProductTable({
  products,
  onArchive,
  onDelete,
}: {
  products: Product[];
  onArchive: (product: Product) => void;
  onDelete: (product: Product) => void;
}) {
  /** Unsorted, products keep the order they arrive in: newest first. */
  const [sort, setSort] = useState<Sort | null>(null);

  const column = sort && COLUMNS.find((c) => c.key === sort.key)!;
  const rows = column
    ? [...products].sort((a, b) => {
        const [x, y] = [column.value(a), column.value(b)];
        const order = typeof x === "number" ? x - (y as number) : x.localeCompare(y as string);
        return sort.ascending ? order : -order;
      })
    : products;

  return (
    <div className="rounded-xl border border-gray-200 bg-white shadow-sm lg:overflow-x-auto">
      {/* Below large screens each product is a short block instead of a table row. */}
      <table className="w-full text-sm max-lg:block lg:min-w-[52rem]">
        <thead className="border-b border-gray-200 bg-gray-50 text-xs text-gray-500 max-lg:hidden">
          <tr>
            {COLUMNS.map(({ key, label, width }) => (
              <th
                key={key}
                scope="col"
                aria-sort={sort?.key === key ? (sort.ascending ? "ascending" : "descending") : "none"}
                className={`px-4 py-2.5 text-left font-semibold ${width}`}
              >
                <button
                  type="button"
                  onClick={() => setSort({ key, ascending: sort?.key === key ? !sort.ascending : true })}
                  className="inline-flex items-center gap-1 font-semibold hover:text-gray-900"
                >
                  {label}
                  {sort?.key === key && (sort.ascending ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                </button>
              </th>
            ))}
            <th scope="col" className="w-px py-2.5 pr-4 pl-[26px] text-left font-semibold whitespace-nowrap">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 max-lg:block">
          {rows.map((product) => {
            const photos = photosOf(product);
            const status = statusOf(product);
            const name = `${product.brand} ${product.model}`;
            return (
              <tr key={product.id} className="hover:bg-orange-50/40 max-lg:grid max-lg:grid-cols-[auto_auto_minmax(0,1fr)] max-lg:items-center max-lg:gap-x-3 max-lg:gap-y-2 max-lg:p-4">
                <td className="px-4 py-3 max-lg:col-span-2 max-lg:p-0">
                  <div className="flex items-center gap-3">
                    <div className="shrink-0">
                      <div className="relative h-14 w-14 overflow-hidden rounded-lg border border-gray-200 bg-[#f3eee7]">
                        {photos[0] ? (
                          // Already sized by the image service.
                          <Image src={photos[0]} alt="" fill unoptimized className="object-contain" />
                        ) : (
                          <ImageIcon className="absolute inset-0 m-auto h-5 w-5 text-orange-300" />
                        )}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold break-words text-gray-900">{product.brand}</p>
                      <p className="break-words text-gray-600">{product.model}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-gray-700 max-lg:p-0">{KIND[product.kind]}</td>
                <td className="px-4 py-3 whitespace-nowrap text-gray-900 tabular-nums max-lg:p-0">{rating(product)?.text ?? "—"}</td>
                <td className="px-4 py-3 font-semibold whitespace-nowrap text-gray-900 tabular-nums max-lg:col-start-3 max-lg:row-start-1 max-lg:justify-self-end max-lg:p-0">
                  {product.indicativePrice ? Number(product.indicativePrice).toLocaleString("en-US") : "—"}
                </td>
                <td className="px-4 py-3 max-lg:justify-self-end max-lg:p-0">
                  <span className={`text-xs font-semibold whitespace-nowrap ${status.tone}`}>{status.label}</span>
                </td>
                <td className="px-4 py-3 max-lg:col-span-3 max-lg:p-0">
                  <div className="flex justify-start gap-1 max-lg:justify-end">
                    {!product.isArchived && (
                      <>
                        <Link href={`/dashboard/products/${product.id}/edit`} aria-label={`Edit ${name}`} className={action}>
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </Link>
                        <button type="button" onClick={() => onArchive(product)} aria-label={`Archive ${name}`} className={action}>
                          <Archive className="h-3.5 w-3.5" /> Archive
                        </button>
                      </>
                    )}
                    <button type="button" onClick={() => onDelete(product)} aria-label={`Delete ${name}`} className={`${action} hover:bg-red-50 hover:text-red-700`}>
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
