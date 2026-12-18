"use client";

import { createContext, useContext } from "react";

import type { Company } from "@/lib/api/companies";

export type DashboardContextValue = {
  company: Company | null;
  setCompany: (company: Company) => void;
};

export const DashboardContext = createContext<DashboardContextValue | null>(null);

export function useDashboard(): DashboardContextValue {
  const ctx = useContext(DashboardContext);
  if (!ctx) throw new Error("useDashboard must be used within the dashboard layout");
  return ctx;
}
