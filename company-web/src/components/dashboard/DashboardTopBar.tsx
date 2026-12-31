"use client";

import { Bell, Building2, CircleUserRound, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import Image from "next/image";
import { useRouter } from "next/navigation";

type ToolButton = {
  id: string;
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  soon?: boolean;
};

export function DashboardTopBar({
  companyName,
  logoUrl,
}: {
  companyName: string;
  logoUrl: string | null;
}) {
  const router = useRouter();

  const tools: ToolButton[] = [
    { id: "profile", label: "Profile", icon: CircleUserRound, onClick: () => router.push("/dashboard/profile") },
    { id: "bell", label: "Notifications", icon: Bell, onClick: () => {}, soon: true },
  ];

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

        <nav aria-label="Account" className="flex flex-none items-center gap-1">
          {tools.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={tool.onClick}
                disabled={tool.soon}
                aria-label={tool.soon ? `${tool.label}, coming soon` : tool.label}
                className="group relative grid h-9 w-9 place-items-center rounded-lg text-gray-500 transition-colors hover:bg-amber-100/60 hover:text-gray-900 disabled:hover:bg-transparent"
              >
                <Icon className="h-5 w-5" />
                {tool.soon && (
                  <span
                    className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-amber-400 ring-2 ring-white"
                    aria-hidden="true"
                  />
                )}
                <span className="pointer-events-none absolute top-[calc(100%+10px)] left-1/2 -translate-x-1/2 rounded-lg bg-gray-900 px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                  {tool.soon ? `${tool.label} — soon` : tool.label}
                </span>
              </button>
            );
          })}
        </nav>
      </motion.div>
    </header>
  );
}
