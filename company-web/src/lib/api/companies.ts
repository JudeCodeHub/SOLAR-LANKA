import { apiFetch } from "./client";

export type DeclaredCredential = {
  name: string;
  issuer: string;
};

export type CompanyCreateInput = {
  name: string;
  serviceDistricts: string[];
  services: string[];
  description?: string;
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
  officeAddress?: string;
  declaredCredentials?: DeclaredCredential[];
};

type Clearable = "description" | "contactEmail" | "contactPhone" | "website" | "officeAddress";
/** `null` clears a field; leaving it out keeps it. */
export type CompanyProfileUpdateInput = Partial<Omit<CompanyCreateInput, Clearable>> & Partial<Record<Clearable, string | null>>;

export type CompanyLogo = {
  id: string;
  category: string;
  url: string;
};

export type Company = {
  id: string;
  name: string;
  publicationStatus: "draft" | "pending" | "approved" | "rejected";
  description: string | null;
  serviceDistricts: string[];
  services: string[];
  declaredCredentials: DeclaredCredential[];
  contactEmail: string | null;
  contactPhone: string | null;
  website: string | null;
  officeAddress: string | null;
  createdAt: string;
  logo: CompanyLogo | null;
};

export function createCompany(input: CompanyCreateInput, token: string | null) {
  return apiFetch<Company>("/companies", {
    method: "POST",
    body: input,
    token,
  });
}

export function submitCompany(companyId: string, token: string | null) {
  return apiFetch(`/companies/${companyId}/submit`, {
    method: "POST",
    token,
  });
}

export function readCompany(companyId: string, token: string | null) {
  return apiFetch<Company>(`/companies/${companyId}`, { token });
}

export function updateCompanyProfile(
  companyId: string,
  input: CompanyProfileUpdateInput,
  token: string | null,
) {
  return apiFetch<Company>(`/companies/${companyId}`, {
    method: "PATCH",
    body: input,
    token,
  });
}

export type CurrentUser = {
  id: string;
  memberships: { companyId: string; companyName: string; role: string }[];
};

export function readCurrentUser(token: string | null) {
  return apiFetch<CurrentUser>("/users/me", { token });
}
