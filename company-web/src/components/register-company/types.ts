export type RegisterCompanyState = {
  name: string;
  logoFile: File | null;
  logoPreviewUrl: string | null;
  description: string;
  serviceDistricts: string[];
  services: string[];
  contactEmail: string;
  contactPhone: string;
  website: string;
  officeAddress: string;
  credentials: { name: string; issuer: string }[];
};

export const INITIAL_STATE: RegisterCompanyState = {
  name: "",
  logoFile: null,
  logoPreviewUrl: null,
  description: "",
  serviceDistricts: [],
  services: [],
  contactEmail: "",
  contactPhone: "",
  website: "",
  officeAddress: "",
  credentials: [],
};

export type StepProps = {
  value: RegisterCompanyState;
  onChange: (patch: Partial<RegisterCompanyState>) => void;
};
