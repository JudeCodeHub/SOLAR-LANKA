"use client";

import { Building2 } from "lucide-react";
import { motion } from "motion/react";
import Image from "next/image";
import { useRouter } from "next/navigation";

import { AccountMenu } from "@/components/dashboard/AccountMenu";
import { NotificationBell } from "@/components/dashboard/notifications/NotificationBell";

export function DashboardTopBar({
  companyName,
  logoUrl,
}: {
  companyName: string;
  logoUrl: string | null;
}) {
  const router = useRouter();

  return (
    <header className="sticky top-0 z-20 border-b border-white bg-amber-50/70 px-4 py-4 backdrop-blur-sm sm:px-6 md:pl-[128px]">
      <motion.div
        className="mx-auto flex max-w-[1600px] items-center justify-between gap-3"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
      >
        <button
          type="button"
          onClick={() => router.push("/dashboard/overview")}
          className="inline-flex min-w-0 items-center gap-2.5 rounded-2xl"
        >
          <span className="grid h-10 w-10 flex-none place-items-center overflow-hidden rounded-full bg-white shadow-sm ring-1 ring-white">
            {logoUrl ? (
              <Image src={logoUrl} alt="" width={40} height={40} className="h-full w-full object-cover" unoptimized />
            ) : (
              <Building2 className="h-5 w-5 text-gray-300" aria-hidden="true" />
            )}
          </span>
          <span className="truncate text-left text-[15px] font-semibold text-gray-900">{companyName}</span>
        </button>

        <nav aria-label="Account" className="flex flex-none items-center gap-2">
          <NotificationBell />
          <AccountMenu />
        </nav>
      </motion.div>
    </header>
  );
}
