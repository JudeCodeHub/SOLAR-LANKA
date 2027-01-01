"use client";

import { Building2, CircleUserRound, Settings } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { authClient } from "@/lib/auth-client";

const ID = "account-menu";
const row = "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold";

/**
 * The profile button and its popup: beside the button on a wide screen, up from
 * the bottom on a phone. The browser closes it on Escape or an outside press.
 */
export function AccountMenu() {
  const { company } = useDashboard();
  const { data: session } = authClient.useSession();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const logo = company?.logo?.url;

  // The popup sits in the top layer, so it is told where its button is.
  function place() {
    const box = button.current?.getBoundingClientRect();
    if (!box) return;
    menu.current?.style.setProperty("--top", `${box.bottom + 10}px`);
    menu.current?.style.setProperty("--right", `${document.documentElement.clientWidth - box.right}px`);
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={ID}
        onClick={place}
        aria-label="Account"
        className="grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-white text-gray-500 ring-1 ring-amber-200 transition-[box-shadow,scale] hover:ring-2 hover:ring-[var(--brand-orange)] active:scale-95"
      >
        {logo ? <Image src={logo} alt="" width={36} height={36} className="h-full w-full object-cover" unoptimized /> : <CircleUserRound aria-hidden className="h-5 w-5" />}
      </button>
      <div
        ref={menu}
        id={ID}
        popover="auto"
        role="dialog"
        aria-label="Account"
        className="fixed inset-auto inset-x-0 bottom-0 m-0 w-full max-w-none rounded-t-3xl border border-[#eadfd3] bg-white p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-gray-900 shadow-[0_24px_50px_-20px_rgba(60,30,10,.35)] transition-[opacity,translate] duration-150 ease-out backdrop:bg-black/30 motion-reduce:transition-none sm:inset-x-auto sm:top-[var(--top)] sm:right-[var(--right)] sm:bottom-auto sm:w-72 sm:rounded-2xl sm:pb-2 sm:backdrop:bg-transparent starting:open:translate-y-1 starting:open:opacity-0"
      >
        <div className="flex items-center gap-3 rounded-xl bg-[#fff5ea] p-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-white">
            {logo ? <Image src={logo} alt="" width={44} height={44} className="h-full w-full object-cover" unoptimized /> : <Building2 aria-hidden className="h-5 w-5 text-gray-400" />}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{company?.name}</span>
            {session?.user?.email && <span className="block truncate text-xs text-gray-600">{session.user.email}</span>}
            {company?.publicationStatus === "approved" && <span className="mt-1 inline-block rounded-md bg-green-100 px-1.5 py-0.5 text-[11px] font-semibold text-green-800">Approved listing</span>}
          </span>
        </div>
        <div className="mt-1">
          <Link href="/dashboard/settings?tab=company" onClick={() => menu.current?.hidePopover()} className={`${row} hover:bg-orange-50 hover:text-orange-700`}>
            <Building2 aria-hidden className="h-4 w-4" />
            Company profile
          </Link>
          <Link href="/dashboard/settings?tab=account" onClick={() => menu.current?.hidePopover()} className={`${row} hover:bg-orange-50 hover:text-orange-700`}>
            <Settings aria-hidden className="h-4 w-4" />
            Settings
          </Link>
        </div>
      </div>
    </>
  );
}
