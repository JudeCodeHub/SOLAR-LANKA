"use client";

import { Archive, ArrowLeft, BatteryCharging, FileText, PanelTop, Plug, SunMedium, Upload, X, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { useConfirm } from "@/components/dashboard/ConfirmDialog";
import { FilterDropdown } from "@/components/dashboard/FilterDropdown";
import { ApiError } from "@/lib/api/client";
import { uploadProductMedia } from "@/lib/api/media";
import { archiveProduct, createProduct, updateProduct, type Product, type ProductKind } from "@/lib/api/products";
import { getAuthToken } from "@/lib/auth-client";

import { PhotoGallery, type Photo } from "./PhotoGallery";
import { datasheetsOf, photosOf } from "./product-files";
import { INVERTER_GROUPS, PANEL_GROUPS, type SpecField } from "./spec-fields";

const field =
  "mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-100 disabled:bg-gray-50 disabled:text-gray-500";
const card = "rounded-xl border border-gray-200 bg-white px-5 shadow-sm";
/** A titled part of the details card. */
const part = "py-5";
const heading = "text-sm font-semibold text-gray-900";

const KINDS = [
  { value: "panel", label: "Solar panel", Icon: PanelTop },
  { value: "inverter", label: "Inverter", Icon: Zap },
] as const;

const CATEGORIES = [
  { value: "", label: "Not specified", Icon: Plug },
  { value: "on_grid", label: "On-grid", Icon: Zap },
  { value: "off_grid", label: "Off-grid", Icon: BatteryCharging },
  { value: "hybrid", label: "Hybrid", Icon: SunMedium },
] as const;

type Specs = Record<string, string>;
type Sheet = { url: string; file?: File };

/** The saved specifications as the text shown in the inputs; "545.000" reads as 545. */
function specsOf(product: Product | null): Specs {
  const spec = (product?.panel ?? product?.inverter ?? {}) as Record<string, unknown>;
  const numeric = new Set([...PANEL_GROUPS, ...INVERTER_GROUPS].flatMap((g) => g.fields).filter((f) => f.type === "number").map((f) => f.key));
  return Object.fromEntries(
    Object.entries(spec).map(([key, value]) => [key, value === null || value === undefined ? "" : String(numeric.has(key) ? Number(value) : value)]),
  );
}

/** Every specification of the kind is sent, so that a cleared input clears the saved value. */
function specPayload(kind: ProductKind, specs: Specs) {
  const fields = (kind === "panel" ? PANEL_GROUPS : INVERTER_GROUPS).flatMap((g) => g.fields);
  return Object.fromEntries(
    fields.map(({ key, type }) => {
      const value = (specs[key] ?? "").trim();
      return [key, value === "" ? null : type === "number" ? Number(value) : value];
    }),
  );
}

const fileName = (url: string) => decodeURIComponent(url.split("?")[0].split("/").pop() ?? "Datasheet");

export function ProductEditor({ companyId, initial }: { companyId: string; initial: Product | null }) {
  const router = useRouter();
  const confirm = useConfirm();
  const product = initial;
  const [kind, setKind] = useState<ProductKind>(initial?.kind ?? "panel");
  const [brand, setBrand] = useState(initial?.brand ?? "");
  const [model, setModel] = useState(initial?.model ?? "");
  const [price, setPrice] = useState(initial?.indicativePrice ? String(Number(initial.indicativePrice)) : "");
  const [provisional, setProvisional] = useState(initial?.isDemoPrice ?? false);
  const [sourceUrl, setSourceUrl] = useState(initial?.sourceUrl ?? "");
  const [claim, setClaim] = useState(initial?.companyClaim ?? "");
  const [specs, setSpecs] = useState<Specs>(() => specsOf(initial));
  const [photos, setPhotos] = useState<Photo[]>(() => (initial ? photosOf(initial).map((url) => ({ url })) : []));
  const [sheets, setSheets] = useState<Sheet[]>(() => (initial ? datasheetsOf(initial).map((url) => ({ url })) : []));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const archived = product?.isArchived ?? false;
  const message = (err: unknown) => (err instanceof ApiError ? err.message : "The product could not be saved.");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const token = getAuthToken();
    const amount = price.trim() ? Number(price) : null;
    const details = {
      brand: brand.trim(),
      model: model.trim(),
      indicativePrice: amount,
      currency: amount === null ? null : "LKR",
      isDemoPrice: provisional,
      sourceUrl: sourceUrl.trim() || null,
      companyClaim: claim.trim() || null,
    };
    const spec = kind === "panel" ? { panel: specPayload(kind, specs) } : { inverter: specPayload(kind, specs) };
    let id = product?.id;
    try {
      // Files are stored against a product, so a new one has to exist first.
      id ??= (await createProduct(companyId, { kind, ...details, ...spec }, token)).id;
      const upload = async (category: "product_image" | "product_datasheet", items: Sheet[], keep: (items: Sheet[]) => void) => {
        const done = [...items];
        for (const [index, item] of done.entries()) {
          if (!item.file) continue;
          done[index] = { url: await uploadProductMedia(category, id!, item.file, token) };
          // Remembered at once, so a retry does not upload it twice.
          keep([...done]);
        }
        return done.map((item) => item.url);
      };
      const imageUrls = await upload("product_image", photos, setPhotos);
      const datasheetUrls = await upload("product_datasheet", sheets, setSheets);
      await updateProduct(companyId, id, { ...details, ...spec, imageUrls, datasheetUrls }, token);
      toast.success("Product saved");
      router.replace("/dashboard/products");
    } catch (err) {
      if (!product && id) {
        toast.error(`The product was added, but not all files were saved. ${message(err)}`);
        router.replace(`/dashboard/products/${id}/edit`);
        return;
      }
      setError(message(err));
    } finally {
      setSaving(false);
    }
  }

  async function archive() {
    const approved = await confirm({ title: "Archive product?", message: `"${product!.brand} ${product!.model}" will no longer be offered. This action cannot be reversed.`, action: "Archive" });
    if (!approved) return;
    try {
      await archiveProduct(companyId, product!.id, getAuthToken());
      toast.success("Product archived");
      router.replace("/dashboard/products");
    } catch (err) {
      setError(message(err));
    }
  }

  const spec = (item: SpecField) => {
    const value = specs[item.key] ?? "";
    const set = (next: string) => setSpecs((current) => ({ ...current, [item.key]: next }));
    if (item.type === "category") {
      return (
        <div key={item.key} className="text-xs text-gray-500">
          {item.label}
          <FilterDropdown heading={item.label} options={CATEGORIES} value={value as (typeof CATEGORIES)[number]["value"]} onChange={set} className="mt-1 w-full" />
        </div>
      );
    }
    return (
      <label key={item.key} className={`text-xs text-gray-500 ${item.type === "long" ? "sm:col-span-full" : ""}`}>
        {item.label}
        {item.type === "long" ? (
          <textarea rows={2} maxLength={item.maxLength} value={value} onChange={(e) => set(e.target.value)} className={`${field} resize-none`} data-no-scrollbar />
        ) : (
          <input
            type={item.type ?? "text"}
            {...(item.type === "number" && { min: 0, max: item.max, step: item.key === "mpptCount" ? 1 : "any" })}
            maxLength={item.maxLength}
            value={value}
            onChange={(e) => set(e.target.value)}
            className={field}
          />
        )}
      </label>
    );
  };

  return (
    <form onSubmit={(e) => void save(e)} className="flex flex-col gap-4 lg:h-full lg:min-h-0" data-page-no-scrollbar>
      <div className="sticky top-[73px] z-10 flex flex-wrap items-center gap-3 bg-[#fdf6ec]/95 py-3 backdrop-blur-sm lg:static lg:bg-transparent lg:py-0 lg:backdrop-blur-none">
        <div className="mr-auto min-w-0">
          <Link href="/dashboard/products" className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-gray-900">
            <ArrowLeft className="h-3.5 w-3.5" /> Products
          </Link>
          <h1 className="text-2xl font-semibold break-words text-gray-900">{product ? `${product.brand} ${product.model}` : "Add product"}</h1>
        </div>
        {archived && <span className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700">Archived</span>}
        {product && !archived && (
          <button type="button" disabled={saving} onClick={() => void archive()} className="flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3.5 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            <Archive className="h-4 w-4" /> Archive
          </button>
        )}
        {!archived && (
          <button type="submit" disabled={saving || !brand.trim() || !model.trim()} className="rounded-md px-5 py-1.5 text-sm font-semibold text-white shadow-sm disabled:opacity-40" style={{ backgroundColor: "var(--brand-orange)" }}>
            {saving ? "Saving…" : product ? "Save changes" : "Add product"}
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}

      {/* On a wide screen the photos stay put and the details scroll beside them. */}
      <div className="grid items-start gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:items-stretch">
        <div className="lg:min-h-0 lg:overflow-y-auto lg:pb-6" data-no-scrollbar>
          <PhotoGallery photos={photos} onChange={setPhotos} onRejected={setError} disabled={saving || archived} />
        </div>

        <div className="lg:min-h-0 lg:overflow-y-auto lg:pb-6" data-no-scrollbar>
          <fieldset disabled={saving || archived} className={`${card} flex min-w-0 flex-col divide-y divide-gray-100`}>
            <section className={part}>
              <h2 className={heading}>Product</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div className="text-xs text-gray-500">
                  Type
                  {product ? (
                    <input disabled value={kind === "panel" ? "Solar panel" : "Inverter"} aria-label="Type" className={field} />
                  ) : (
                    <FilterDropdown<ProductKind>
                      heading="Type"
                      options={KINDS}
                      value={kind}
                      onChange={(next) => {
                        setKind(next);
                        setSpecs({});
                      }}
                      className="mt-1 w-full"
                    />
                  )}
                </div>
                <label className="text-xs text-gray-500">
                  Brand
                  <input required maxLength={255} value={brand} onChange={(e) => setBrand(e.target.value)} className={field} />
                </label>
                <label className="text-xs text-gray-500">
                  Model
                  <input required maxLength={255} value={model} onChange={(e) => setModel(e.target.value)} className={field} />
                </label>
                <label className="text-xs text-gray-500 sm:col-span-full">
                  Company claim (optional)
                  <textarea rows={2} maxLength={2000} value={claim} onChange={(e) => setClaim(e.target.value)} className={`${field} resize-none`} data-no-scrollbar />
                </label>
              </div>
            </section>

            <section className={part}>
              <h2 className={heading}>Price</h2>
              <div className="mt-3 flex flex-wrap items-end gap-4">
                <label className="min-w-48 flex-1 text-xs text-gray-500">
                  Indicative price (LKR)
                  <input type="number" min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className={field} />
                </label>
                <label className="flex items-center gap-2 pb-2 text-sm text-gray-700">
                  <input type="checkbox" checked={provisional} onChange={(e) => setProvisional(e.target.checked)} className="h-4 w-4 accent-orange-500" />
                  Provisional price
                </label>
              </div>
            </section>

            {(kind === "panel" ? PANEL_GROUPS : INVERTER_GROUPS).map((group) => (
              <section key={group.title} className={part}>
                <h2 className={heading}>{group.title}</h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">{group.fields.map(spec)}</div>
              </section>
            ))}

            <section className={part}>
              <h2 className={heading}>Documents</h2>
              <ul className="mt-3 flex flex-col gap-2">
                {sheets.map((sheet, index) => (
                  <li key={sheet.url} className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-1.5 text-sm">
                    <FileText className="h-4 w-4 shrink-0 text-orange-500" />
                    {sheet.file ? (
                      <span className="min-w-0 flex-1 truncate text-gray-900">{sheet.file.name}</span>
                    ) : (
                      <a href={sheet.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-gray-900 hover:underline">
                        {fileName(sheet.url)}
                      </a>
                    )}
                    <button type="button" onClick={() => setSheets(sheets.filter((_, i) => i !== index))} aria-label={`Remove datasheet ${index + 1}`} className="rounded-md p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900">
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
              <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-md border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-700 focus-within:border-orange-400 hover:bg-gray-50">
                <Upload className="h-4 w-4 text-orange-500" />
                Add datasheet
                <input
                  type="file"
                  accept="application/pdf"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) setSheets([...sheets, { file, url: URL.createObjectURL(file) }]);
                    e.target.value = "";
                  }}
                />
              </label>
              <label className="mt-4 block text-xs text-gray-500">
                Manufacturer product page (optional)
                <input type="url" maxLength={2000} value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} className={field} />
              </label>
            </section>
          </fieldset>
        </div>
      </div>
    </form>
  );
}
