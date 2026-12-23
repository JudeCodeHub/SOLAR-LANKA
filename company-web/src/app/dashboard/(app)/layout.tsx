"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { DashboardContext } from "@/components/dashboard/DashboardContext";
import { DashboardDock } from "@/components/dashboard/DashboardDock";
import { DashboardTopBar } from "@/components/dashboard/DashboardTopBar";
import { readCompany, readCurrentUser, type Company } from "@/lib/api/companies";
import { getAuthToken } from "@/lib/auth-client";

export default function DashboardAppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [company, setCompany] = useState<Company | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const token = getAuthToken();
      if (!token) {
        router.replace("/sign-in");
        return;
      }
      const user = await readCurrentUser(token);
      const membership = user.memberships[0];
      if (!membership) {
        router.replace("/register-company");
        return;
      }
      const fullCompany = await readCompany(membership.companyId, token);
      if (cancelled) return;
      if (fullCompany.publicationStatus !== "approved") {
        router.replace("/dashboard");
        return;
      }
      setCompany(fullCompany);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <DashboardContext.Provider value={{ company, setCompany }}>
      <div className="relative min-h-screen overflow-hidden bg-[#fdf6ec]">
        <div className="dashboard-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <DashboardTopBar companyName={company?.name ?? ""} logoUrl={company?.logo?.url ?? null} />
        <DashboardDock />
        <main className="px-4 py-8 sm:px-6 md:pl-[104px]">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </DashboardContext.Provider>
  );
}
