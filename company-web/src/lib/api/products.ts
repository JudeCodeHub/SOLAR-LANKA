import { apiFetch } from "./client";
import type { Page } from "./enquiries";

export type ProductKind = "panel" | "inverter";

export type PanelSpec = {
  wattageW: string | null;
  efficiencyPercent: string | null;
  cellType: string | null;
  voltageAtMaxPowerV: string | null;
  openCircuitVoltageV: string | null;
  currentAtMaxPowerA: string | null;
  shortCircuitCurrentA: string | null;
  productWarrantyYears: string | null;
  performanceWarrantyYears: string | null;
  warrantyDetails: string | null;
  countryOfManufacture: string | null;
};

export type InverterSpec = {
  category: "on_grid" | "off_grid" | "hybrid" | null;
  capacityKw: string | null;
  mpptCount: number | null;
  warrantyYears: string | null;
  warrantyDetails: string | null;
  compatibilityNotes: string | null;
  compatibilitySourceUrl: string | null;
};

export type ProductMedia = { id: string; category: string; url: string };

export type Product = {
  id: string;
  kind: ProductKind;
  brand: string;
  model: string;
  isArchived: boolean;
  imageUrls: string[] | null;
  datasheetUrls: string[] | null;
  sourceUrl: string | null;
  indicativePrice: string | null;
  currency: string | null;
  isDemoPrice: boolean;
  companyClaim: string | null;
  createdAt: string;
  panel: PanelSpec | null;
  inverter: InverterSpec | null;
  media: ProductMedia[];
};

export type ProductCreateInput = {
  kind: ProductKind;
  brand: string;
  model: string;
  imageUrls?: string[] | null;
  datasheetUrls?: string[] | null;
  sourceUrl?: string | null;
  indicativePrice?: number | null;
  currency?: string | null;
  isDemoPrice: boolean;
  companyClaim?: string | null;
  panel?: Partial<PanelSpec>;
  inverter?: Partial<InverterSpec>;
};

export type ProductUpdateInput = Partial<{
  brand: string;
  model: string;
  imageUrls: string[] | null;
  datasheetUrls: string[] | null;
  sourceUrl: string | null;
  indicativePrice: number | null;
  currency: string | null;
  isDemoPrice: boolean;
  companyClaim: string | null;
  panel: Partial<PanelSpec>;
  inverter: Partial<InverterSpec>;
}>;

function base(companyId: string) {
  return `/companies/${companyId}/products`;
}

export function listProducts(
  companyId: string,
  token: string | null,
  params?: { limit?: number; offset?: number },
) {
  const search = new URLSearchParams();
  if (params?.limit) search.set("limit", String(params.limit));
  if (params?.offset) search.set("offset", String(params.offset));
  const query = search.toString();
  return apiFetch<Page<Product>>(`${base(companyId)}${query ? `?${query}` : ""}`, { token });
}

export function getProduct(companyId: string, productId: string, token: string | null) {
  return apiFetch<Product>(`${base(companyId)}/${productId}`, { token });
}

export function createProduct(companyId: string, input: ProductCreateInput, token: string | null) {
  return apiFetch<Product>(base(companyId), { method: "POST", body: input, token });
}

export function updateProduct(
  companyId: string,
  productId: string,
  input: ProductUpdateInput,
  token: string | null,
) {
  return apiFetch<Product>(`${base(companyId)}/${productId}`, {
    method: "PATCH",
    body: input,
    token,
  });
}

export function archiveProduct(companyId: string, productId: string, token: string | null) {
  return apiFetch<Product>(`${base(companyId)}/${productId}/archive`, {
    method: "POST",
    token,
  });
}

export function deleteProduct(companyId: string, productId: string, token: string | null) {
  return apiFetch<void>(`${base(companyId)}/${productId}`, { method: "DELETE", token });
}
