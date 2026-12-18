"use client";

import { CheckCircle2, Clock, FileEdit, RefreshCw, XCircle } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Logo } from "@/components/brand/logo";
import { readCompany, readCurrentUser, type Company } from "@/lib/api/companies";
import { getAuthToken } from "@/lib/auth-client";

const STATUS_COPY: Record<
  Company["publicationStatus"],
  { title: string; body: string; icon: typeof Clock }
> = {
  draft: {
    title: "Your registration isn't submitted yet",
    body: "Finish the registration form to submit your company for review.",
    icon: FileEdit,
  },
  pending: {
    title: "We're reviewing your account",
    body: "Your company is under review. You'll get an email as soon as an admin approves it — this usually doesn't take long.",
    icon: Clock,
  },
  rejected: {
    title: "Your submission needs changes",
    body: "An admin reviewed your submission and returned it. Update your details and resubmit whenever you're ready.",
    icon: XCircle,
  },
  approved: {
    title: "You're live on Solar Lanka",
    body: "Your company is approved and visible to customers. The full vendor dashboard is coming soon.",
    icon: CheckCircle2,
  },
};

const POLL_INTERVAL_MS = 15_000;

export default function DashboardPage() {
  const router = useRouter();
  const [company, setCompany] = useState<Company | null>(null);
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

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
      if (fullCompany.publicationStatus === "approved") {
        router.replace("/dashboard/overview");
        return;
      }
      setCompany(fullCompany);
      setCompanyId(membership.companyId);
      setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [router]);

  // While the submission is still under review, keep checking in the
  // background so an approval or rejection shows up without a manual refresh.
  useEffect(() => {
    if (!companyId || company?.publicationStatus !== "pending") return;
    const token = getAuthToken();
    if (!token) return;

    const id = setInterval(() => {
      void readCompany(companyId, token).then(setCompany);
    }, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [companyId, company?.publicationStatus]);

  async function handleRefresh() {
    if (!companyId) return;
    const token = getAuthToken();
    if (!token) return;
    setRefreshing(true);
    try {
      setCompany(await readCompany(companyId, token));
    } finally {
      setRefreshing(false);
    }
  }

  const copy = company ? STATUS_COPY[company.publicationStatus] : null;
  const Icon = copy?.icon;

  return (
    <div className="relative min-h-screen bg-amber-50/50">
      <header className="absolute inset-x-0 top-0 px-6 py-8 sm:px-10">
        <Link href="/" className="inline-flex items-center">
          <Logo height={40} className="text-gray-900" />
        </Link>
      </header>
      <main className="flex min-h-screen items-center justify-center px-4 py-8 sm:px-6">
        {loading || !copy || !Icon ? (
          <p className="text-sm text-gray-500">Loading...</p>
        ) : (
          <div className="grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-2xl border border-amber-200 bg-white/90 shadow-sm lg:grid-cols-2 lg:min-h-[32rem]">
            <div
              className="flex flex-col items-start justify-center gap-6 p-10 sm:p-14"
              style={{
                background:
                  "radial-gradient(120% 140% at 15% 10%, white 0%, white 35%, color-mix(in srgb, var(--brand-orange) 18%, white) 68%, color-mix(in srgb, var(--brand-orange) 32%, white) 100%)",
              }}
            >
              <div
                className="flex h-16 w-16 items-center justify-center rounded-full"
                style={{ backgroundColor: "color-mix(in srgb, var(--brand-orange) 15%, white)" }}
              >
                <Icon className="h-8 w-8" style={{ color: "var(--brand-orange)" }} />
              </div>
              <div>
                <h1 className="mb-2 text-2xl font-semibold text-gray-900">{copy.title}</h1>
                <p className="text-base text-gray-600">{copy.body}</p>
              </div>
              <div className="flex flex-wrap gap-3">
                {company?.publicationStatus === "rejected" && (
                  <Link
                    href="/register-company"
                    className="inline-flex items-center rounded-full px-6 py-2.5 text-sm font-medium text-white"
                    style={{ backgroundColor: "var(--brand-orange)" }}
                  >
                    Update and resubmit
                  </Link>
                )}
                {company?.publicationStatus === "draft" && (
                  <Link
                    href="/register-company"
                    className="inline-flex items-center rounded-full px-6 py-2.5 text-sm font-medium text-white"
                    style={{ backgroundColor: "var(--brand-orange)" }}
                  >
                    Continue registration
                  </Link>
                )}
                {company?.publicationStatus === "pending" && (
                  <button
                    type="button"
                    onClick={handleRefresh}
                    disabled={refreshing}
                    className="check-status-btn inline-flex items-center gap-2 rounded-lg px-6 py-2.5 text-sm font-semibold disabled:opacity-50"
                  >
                    <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
                    {refreshing ? "Checking..." : "Check status"}
                  </button>
                )}
              </div>
            </div>
            <div className="relative hidden lg:block">
              <Image
                src="/photos/journey-installation.png"
                alt="Solar installers mounting a panel on a tiled roof"
                fill
                sizes="(min-width: 1024px) 50vw, 0px"
                className="object-cover"
                priority
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
              <div className="absolute right-8 bottom-8 left-8 text-white">
                <h2 className="text-xl font-semibold">Power your business, seamlessly</h2>
                <p className="mt-2 text-sm text-white/80">
                  Join Solar Lanka to reach homeowners across the island and manage enquiries, quotes, and
                  installs in real time.
                </p>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
