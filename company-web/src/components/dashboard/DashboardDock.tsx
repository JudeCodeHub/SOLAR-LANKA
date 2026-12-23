"use client";

import { CalendarClock, CircleHelp, FileText, Inbox, LayoutGrid, LogOut, Megaphone, Package, Users, Wrench } from "lucide-react";
import { motion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";

import { signOut } from "@/lib/auth-client";

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

type DockButton = {
  id: string;
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  href?: string;
  soon?: boolean;
};

/**
 * The floating content nav from the reference layout: a plain white pill,
 * docked to the left edge on desktop, a bar along the bottom on mobile.
 * Icons we don't have a real feature for yet (site visits, team) are kept
 * as inert boilerplate, not wired to anything.
 */
export function DashboardDock() {
  const router = useRouter();
  const pathname = usePathname();

  async function handleSignOut() {
    await signOut();
    router.replace("/sign-in");
  }

  const buttons: DockButton[] = [
    {
      id: "overview",
      label: "Overview",
      icon: LayoutGrid,
      href: "/dashboard/overview",
      onClick: () => router.push("/dashboard/overview"),
    },
    {
      id: "enquiries",
      label: "Enquiries",
      icon: Inbox,
      href: "/dashboard/enquiries",
      onClick: () => router.push("/dashboard/enquiries"),
    },
    {
      id: "offers",
      label: "Offers",
      icon: FileText,
      href: "/dashboard/offers",
      onClick: () => router.push("/dashboard/offers"),
    },
    {
      id: "promotions",
      label: "Promotions",
      icon: Megaphone,
      href: "/dashboard/promotions",
      onClick: () => router.push("/dashboard/promotions"),
    },
    {
      id: "products",
      label: "Products",
      icon: Package,
      href: "/dashboard/products",
      onClick: () => router.push("/dashboard/products"),
    },
    {
      id: "installations",
      label: "Installations",
      icon: Wrench,
      href: "/dashboard/installations",
      onClick: () => router.push("/dashboard/installations"),
    },
    {
      id: "site-visits",
      label: "Site visits",
      icon: CalendarClock,
      href: "/dashboard/site-visits",
      onClick: () => {},
      soon: true,
    },
    {
      id: "team",
      label: "Team",
      icon: Users,
      href: "/dashboard/team",
      onClick: () => {},
      soon: true,
    },
    {
      id: "support",
      label: "Support",
      icon: CircleHelp,
      href: "/dashboard/support",
      onClick: () => router.push("/dashboard/support"),
    },
    {
      id: "signout",
      label: "Sign out",
      icon: LogOut,
      onClick: handleSignOut,
    },
  ];

  return (
    <div className="fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 flex justify-center lg:inset-x-auto lg:bottom-0 lg:left-7 lg:top-3 lg:items-center">
      <motion.nav
        aria-label="Workspace tools"
        className="relative flex gap-1 rounded-full border border-amber-400 bg-white p-2 shadow-[0_20px_40px_-18px_rgba(20,20,20,.25)] lg:flex-col"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.7, ease: EXPO, delay: 0.1 }}
      >
        {buttons.map((btn) => {
          const Icon = btn.icon;
          const active = btn.href ? pathname?.startsWith(btn.href) : false;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={btn.onClick}
              disabled={btn.soon}
              aria-label={btn.soon ? `${btn.label}, coming soon` : btn.label}
              className="group relative flex w-[60px] flex-col items-center gap-0.5 py-1.5 transition-colors disabled:hover:bg-transparent"
            >
              <span
                className={`grid h-9 w-9 place-items-center rounded-full text-gray-700 transition-colors group-hover:bg-[var(--brand-orange)] group-hover:text-white ${active ? "bg-[var(--brand-orange)] text-white" : ""}`}
              >
                <Icon className="h-5 w-5" />
              </span>
              <span className="text-[10px] leading-tight font-medium text-gray-600">
                {btn.label}
              </span>
            </button>
          );
        })}
      </motion.nav>
    </div>
  );
}
