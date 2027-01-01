"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Toaster } from "sonner";

import { ConfirmProvider } from "@/components/dashboard/ConfirmDialog";

import { DashboardContext } from "@/components/dashboard/DashboardContext";
import { DashboardDock } from "@/components/dashboard/DashboardDock";
import { DashboardTopBar } from "@/components/dashboard/DashboardTopBar";
import { LoadError } from "@/components/dashboard/LoadError";
import { TechnicianNotice } from "@/components/dashboard/TechnicianNotice";
import { NotificationsProvider } from "@/components/dashboard/notifications/NotificationsContext";
import { ApiError } from "@/lib/api/client";
import { readCompany, readCurrentUser, type Company } from "@/lib/api/companies";
import { getAuthToken, setAuthToken } from "@/lib/auth-client";

export default function DashboardAppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  // The requests inbox, the chats and the product form fill the window and scroll inside their own panes.
  const pathname = usePathname();
  const fitsWindow = pathname.startsWith("/dashboard/requests") || pathname.startsWith("/dashboard/messages") || pathname.startsWith("/dashboard/products/");
  const [company, setCompany] = useState<Company | null>(null);

  const [problem, setProblem] = useState<"failed" | "technician" | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const token = getAuthToken();
      if (!token) {
        router.replace("/sign-in");
        return;
      }
      const user = await readCurrentUser(token);
      const membership = user.memberships.find((item) => item.role !== "technician");
      if (!membership) {
        if (user.memberships.length > 0) setProblem("technician");
        else router.replace("/register-company");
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
    load().catch((error) => {
      if (cancelled) return;
      if (error instanceof ApiError && error.status === 401) {
        setAuthToken(null);
        router.replace("/sign-in");
      } else {
        setProblem("failed");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [router, attempt]);

  function retry() {
    setProblem(null);
    setAttempt((count) => count + 1);
  }

  if (problem === "technician") return <TechnicianNotice />;

  return (
    <DashboardContext.Provider value={{ company, setCompany }}>
      <div className={`relative min-h-screen overflow-x-clip bg-[#fdf6ec] ${fitsWindow ? "lg:flex lg:h-dvh lg:min-h-0 lg:flex-col lg:overflow-hidden" : ""}`}>
        <div className="dashboard-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <NotificationsProvider>
          <DashboardTopBar companyName={company?.name ?? ""} logoUrl={company?.logo?.url ?? null} />
          <DashboardDock />
          <main className={`px-4 py-8 sm:px-6 md:pl-[128px] ${fitsWindow ? `lg:min-h-0 lg:flex-1 lg:pb-0 ${pathname.startsWith("/dashboard/messages") ? "lg:pt-0" : "lg:pt-6"}` : ""}`}>
            <div className={`mx-auto max-w-[1600px] ${fitsWindow ? "lg:h-full" : ""}`}>
              {problem === "failed" ? <LoadError onRetry={retry} /> : <ConfirmProvider>{children}</ConfirmProvider>}
            </div>
          </main>
        </NotificationsProvider>
        <Toaster position="bottom-right" richColors />
      </div>
    </DashboardContext.Provider>
  );
}
