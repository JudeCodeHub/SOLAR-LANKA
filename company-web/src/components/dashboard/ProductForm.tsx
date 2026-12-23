"use client";

import { useState } from "react";

import { ApiError } from "@/lib/api/client";
import { uploadProductMedia } from "@/lib/api/media";
import {
  createProduct,
  updateProduct,
  type InverterSpec,
  type PanelSpec,
  type Product,
  type ProductKind,
} from "@/lib/api/products";
import { getAuthToken } from "@/lib/auth-client";

const inputClass =
  "rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-[var(--brand-orange)] focus:outline-none";
const labelClass = "flex flex-col gap-1 text-xs font-medium text-gray-600";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className={labelClass}>
      {label}
      {children}
    </label>
  );
}

type PanelFormState = { [K in keyof PanelSpec]: string };
type InverterFormState = { [K in keyof InverterSpec]: string };

const EMPTY_PANEL: PanelFormState = {
  wattageW: "",
  efficiencyPercent: "",
  cellType: "",
  voltageAtMaxPowerV: "",
  openCircuitVoltageV: "",
  currentAtMaxPowerA: "",
  shortCircuitCurrentA: "",
  productWarrantyYears: "",
  performanceWarrantyYears: "",
  warrantyDetails: "",
  countryOfManufacture: "",
};

const EMPTY_INVERTER: InverterFormState = {
  category: "",
  capacityKw: "",
  mpptCount: "",
  warrantyYears: "",
  warrantyDetails: "",
  compatibilityNotes: "",
  compatibilitySourceUrl: "",
};

function toSpecState<T extends Record<string, unknown>>(
  empty: Record<string, string>,
  spec: T | null,
): Record<string, string> {
  if (!spec) return empty;
  const out: Record<string, string> = {};
  for (const key of Object.keys(empty)) {
    const value = (spec as Record<string, unknown>)[key];
    out[key] = value === null || value === undefined ? "" : String(value);
  }
  return out;
}

export function ProductForm({
  companyId,
  product,
  onSaved,
}: {
  companyId: string;
  product?: Product;
  onSaved: (product: Product) => void;
}) {
  const isEdit = !!product;
  const [kind] = useState<ProductKind>(product?.kind ?? "panel");
  const [brand, setBrand] = useState(product?.brand ?? "");
  const [model, setModel] = useState(product?.model ?? "");
  const [sourceUrl, setSourceUrl] = useState(product?.sourceUrl ?? "");
  const [indicativePrice, setIndicativePrice] = useState(product?.indicativePrice ?? "");
  const [isDemoPrice, setIsDemoPrice] = useState(product?.isDemoPrice ?? false);
  const [companyClaim, setCompanyClaim] = useState(product?.companyClaim ?? "");

  const [productKind, setProductKind] = useState<ProductKind>(product?.kind ?? kind);
  const [panel, setPanel] = useState<PanelFormState>(
    toSpecState(EMPTY_PANEL, product?.panel ?? null) as PanelFormState,
  );
  const [inverter, setInverter] = useState<InverterFormState>(
    toSpecState(EMPTY_INVERTER, product?.inverter ?? null) as InverterFormState,
  );

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function panelPayload() {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(panel)) {
      if (!value.trim()) continue;
      out[key] = key === "cellType" || key === "warrantyDetails" || key === "countryOfManufacture" ? value : Number(value);
    }
    return out;
  }

  function inverterPayload() {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(inverter)) {
      if (!value.trim()) continue;
      if (key === "mpptCount") out[key] = Number(value);
      else if (key === "capacityKw" || key === "warrantyYears") out[key] = Number(value);
      else out[key] = value;
    }
    return out;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      if (isEdit) {
        const updated = await updateProduct(
          companyId,
          product!.id,
          {
            brand,
            model,
            sourceUrl: sourceUrl.trim() || null,
            indicativePrice: indicativePrice ? Number(indicativePrice) : null,
            currency: indicativePrice ? "LKR" : null,
            isDemoPrice,
            companyClaim: companyClaim.trim() || null,
          },
          getAuthToken(),
        );
        onSaved(updated);
      } else {
        const created = await createProduct(
          companyId,
          {
            kind: productKind,
            brand,
            model,
            sourceUrl: sourceUrl.trim() || null,
            indicativePrice: indicativePrice ? Number(indicativePrice) : null,
            currency: indicativePrice ? "LKR" : null,
            isDemoPrice,
            companyClaim: companyClaim.trim() || null,
            panel: productKind === "panel" ? panelPayload() : undefined,
            inverter: productKind === "inverter" ? inverterPayload() : undefined,
          },
          getAuthToken(),
        );
        onSaved(created);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save this product.");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpload(category: "product_image" | "product_datasheet", file: File) {
    if (!product) return;
    setUploading(true);
    setError(null);
    try {
      const url = await uploadProductMedia(category, product.id, file, getAuthToken());
      const field = category === "product_image" ? "imageUrls" : "datasheetUrls";
      const current = (product[field] ?? []) as string[];
      const updated = await updateProduct(
        companyId,
        product.id,
        { [field]: [...current, url] },
        getAuthToken(),
      );
      onSaved(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not upload this file.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6 rounded-2xl border border-white bg-white/90 p-6">
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Kind">
          <select
            value={productKind}
            onChange={(e) => setProductKind(e.target.value as ProductKind)}
            disabled={isEdit}
            className={inputClass}
          >
            <option value="panel">Panel</option>
            <option value="inverter">Inverter</option>
          </select>
        </Field>
        <Field label="Brand">
          <input value={brand} onChange={(e) => setBrand(e.target.value)} required maxLength={255} className={inputClass} />
        </Field>
        <Field label="Model">
          <input value={model} onChange={(e) => setModel(e.target.value)} required maxLength={255} className={inputClass} />
        </Field>
        <Field label="Indicative price (LKR, optional)">
          <input
            type="number"
            min="0"
            step="0.01"
            value={indicativePrice}
            onChange={(e) => setIndicativePrice(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Source URL (optional)">
          <input value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} maxLength={2000} className={inputClass} />
        </Field>
        <label className="mt-6 flex items-center gap-2 text-xs font-medium text-gray-600">
          <input type="checkbox" checked={isDemoPrice} onChange={(e) => setIsDemoPrice(e.target.checked)} />
          This is a placeholder price, not final
        </label>
      </div>

      <Field label="Company claim (optional)">
        <textarea
          value={companyClaim}
          onChange={(e) => setCompanyClaim(e.target.value)}
          maxLength={2000}
          rows={2}
          className={inputClass}
        />
      </Field>

      {productKind === "panel" ? (
        <fieldset className="flex flex-col gap-3">
          <legend className="text-sm font-semibold text-gray-900">
            Panel specs {isEdit && <span className="font-normal text-gray-500">(read-only after creation)</span>}
          </legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {(Object.keys(EMPTY_PANEL) as (keyof PanelFormState)[]).map((key) => (
              <Field key={key} label={key}>
                <input
                  value={panel[key]}
                  onChange={(e) => setPanel((p) => ({ ...p, [key]: e.target.value }))}
                  disabled={isEdit}
                  className={inputClass}
                />
              </Field>
            ))}
          </div>
        </fieldset>
      ) : (
        <fieldset className="flex flex-col gap-3">
          <legend className="text-sm font-semibold text-gray-900">
            Inverter specs {isEdit && <span className="font-normal text-gray-500">(read-only after creation)</span>}
          </legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {(Object.keys(EMPTY_INVERTER) as (keyof InverterFormState)[]).map((key) => (
              <Field key={key} label={key}>
                <input
                  value={inverter[key]}
                  onChange={(e) => setInverter((p) => ({ ...p, [key]: e.target.value }))}
                  disabled={isEdit}
                  className={inputClass}
                />
              </Field>
            ))}
          </div>
        </fieldset>
      )}

      {isEdit && (
        <fieldset className="flex flex-col gap-3">
          <legend className="text-sm font-semibold text-gray-900">Photos & datasheets</legend>
          <div className="flex flex-col gap-2">
            <Field label="Upload a photo (JPEG/PNG/WebP)">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUpload("product_image", file);
                }}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              {product!.imageUrls?.map((url) => (
                <a key={url} href={url} target="_blank" rel="noreferrer" className="text-xs text-blue-600 underline">
                  photo
                </a>
              ))}
            </div>
            <Field label="Upload a datasheet (PDF)">
              <input
                type="file"
                accept="application/pdf"
                disabled={uploading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUpload("product_datasheet", file);
                }}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              {product!.datasheetUrls?.map((url) => (
                <a key={url} href={url} target="_blank" rel="noreferrer" className="text-xs text-blue-600 underline">
                  datasheet
                </a>
              ))}
            </div>
          </div>
        </fieldset>
      )}

      {!isEdit && (
        <p className="text-xs text-gray-500">
          Photos and datasheets can be added once the product is created, on the next screen.
        </p>
      )}

      <button
        type="submit"
        disabled={saving || !brand.trim() || !model.trim()}
        className="self-start rounded-full px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
        style={{ backgroundColor: "var(--brand-orange)" }}
      >
        {saving ? "Saving..." : isEdit ? "Save changes" : "Create product"}
      </button>
    </form>
  );
}
