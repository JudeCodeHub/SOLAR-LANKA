"use client";

import { CalendarClock, FileText, LayoutGrid, LogOut, Megaphone, Menu, MessageSquare, Package, Users, Wrench, Wallet } from "lucide-react";
import { motion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { READ_EVENT } from "@/components/dashboard/messages/MessagesView";
import { hasUnreadMessages } from "@/lib/api/messages";
import { getAuthToken, signOut } from "@/lib/auth-client";

/** Whether anything is waiting to be read, checked every few seconds. */
function useUnread() {
  const { company } = useDashboard();
  const [unread, setUnread] = useState(false);
  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    const check = () =>
      hasUnreadMessages(company.id, getAuthToken())
        .then((result) => {
          if (!cancelled) setUnread(result.unread);
        })
        // The mark is only a hint; the next check tries again.
        .catch(() => undefined);
    void check();
    const timer = setInterval(check, 10_000);
    window.addEventListener(READ_EVENT, check);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener(READ_EVENT, check);
    };
  }, [company]);
  return unread;
}

/** Shares the sidebar's height, so a page can line up with it. */
function useDockHeight() {
  const dock = useRef<HTMLElement>(null);
  useEffect(() => {
    const node = dock.current;
    if (!node) return;
    // offsetHeight ignores the entrance animation's scale.
    const observer = new ResizeObserver(() => document.documentElement.style.setProperty("--dock-height", `${node.offsetHeight}px`));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return dock;
}

/** What the phone bar shows; the rest sit under More. */
const PHONE_TABS = ["overview", "requests", "messages", "installations"];

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

type DockButton = {
  id: string;
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  href?: string;
  soon?: boolean;
};

function DockItem({ button, active, marked, onPress, className }: { button: DockButton; active: boolean; marked?: boolean; onPress: () => void; className?: string }) {
  const Icon = button.icon;
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={button.soon}
      aria-label={button.soon ? `${button.label}, coming soon` : marked ? `${button.label}, unread` : button.label}
      className={`group relative w-14 md:w-[60px] flex-col items-center gap-0.5 py-1.5 transition-colors disabled:hover:bg-transparent ${className ?? "flex"}`}
    >
      <span
        className={`relative grid h-9 w-9 place-items-center rounded-full text-gray-700 transition-colors group-hover:bg-[var(--brand-orange)] group-hover:text-white ${active ? "bg-[var(--brand-orange)] text-white" : ""}`}
      >
        <Icon className="h-5 w-5" />
        {marked && <span aria-hidden className="absolute top-0.5 right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-red-500" />}
      </span>
      <span className="text-[10px] leading-tight font-medium text-gray-600">{button.label}</span>
    </button>
  );
}

/** The floating navigation: left edge on desktop, bottom bar on phones. */
export function DashboardDock() {
  const router = useRouter();
  const pathname = usePathname();
  const unread = useUnread();
  const dock = useDockHeight();
  const [more, setMore] = useState(false);

  useEffect(() => {
    if (!more) return;
    const close = (event: KeyboardEvent) => event.key === "Escape" && setMore(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [more]);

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
      id: "products",
      label: "Products",
      icon: Package,
      href: "/dashboard/products",
      onClick: () => router.push("/dashboard/products"),
    },
    {
      id: "promotions",
      label: "Promotions",
      icon: Megaphone,
      href: "/dashboard/promotions",
      onClick: () => router.push("/dashboard/promotions"),
    },
    {
      id: "requests",
      label: "Requests",
      icon: FileText,
      href: "/dashboard/requests",
      onClick: () => router.push("/dashboard/requests"),
    },
    {
      id: "messages",
      label: "Inbox",
      icon: MessageSquare,
      href: "/dashboard/messages",
      onClick: () => router.push("/dashboard/messages"),
    },
    {
      id: "site-visits",
      label: "Site visits",
      icon: CalendarClock,
      href: "/dashboard/site-visits",
      onClick: () => router.push("/dashboard/site-visits"),
    },
    {
      id: "installations",
      label: "Installations",
      icon: Wrench,
      href: "/dashboard/installations",
      onClick: () => router.push("/dashboard/installations"),
    },
    {
      id: "payments",
      label: "Payments",
      icon: Wallet,
      href: "/dashboard/payments",
      onClick: () => router.push("/dashboard/payments"),
    },
    {
      id: "team",
      label: "Team",
      icon: Users,
      href: "/dashboard/team",
      onClick: () => router.push("/dashboard/team"),
    },
    {
      id: "signout",
      label: "Sign out",
      icon: LogOut,
      onClick: handleSignOut,
    },
  ];

  const isActive = (button: DockButton) => Boolean(button.href && pathname?.startsWith(button.href));
  const hidden = buttons.filter((button) => !PHONE_TABS.includes(button.id));
  const press = (button: DockButton) => {
    setMore(false);
    button.onClick();
  };

  return (
    <>
      {more && <button type="button" aria-label="Close menu" onClick={() => setMore(false)} className="fixed inset-0 z-30 bg-black/20 md:hidden" />}
      <div className="fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 flex justify-center md:inset-x-auto md:bottom-0 md:left-7 md:top-3 md:items-center">
        {more && (
          <div id="more-menu" className="absolute bottom-full mb-2 grid grid-cols-3 justify-items-center gap-2 rounded-3xl border border-amber-400 bg-white p-3 shadow-[0_20px_40px_-18px_rgba(20,20,20,.35)] md:hidden">
            {hidden.map((button) => (
              <DockItem key={button.id} button={button} active={isActive(button)} onPress={() => press(button)} />
            ))}
          </div>
        )}
        <motion.nav
          ref={dock}
          aria-label="Workspace tools"
          className="relative flex gap-0.5 rounded-full md:gap-1 border border-amber-400 bg-white p-2 shadow-[0_20px_40px_-18px_rgba(20,20,20,.25)] md:flex-col"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, ease: EXPO, delay: 0.1 }}
        >
          {buttons.map((button) => (
            <DockItem
              key={button.id}
              button={button}
              active={isActive(button)}
              marked={button.id === "messages" && unread}
              onPress={() => press(button)}
              className={PHONE_TABS.includes(button.id) ? "flex" : "hidden md:flex"}
            />
          ))}
          <button type="button" aria-expanded={more} aria-controls="more-menu" onClick={() => setMore((open) => !open)} className="flex w-14 flex-col items-center gap-0.5 py-1.5 md:hidden">
            <span className={`grid h-9 w-9 place-items-center rounded-full ${more || hidden.some(isActive) ? "bg-[var(--brand-orange)] text-white" : "text-gray-700"}`}>
              <Menu className="h-5 w-5" />
            </span>
            <span className="text-[10px] leading-tight font-medium text-gray-600">More</span>
          </button>
        </motion.nav>
      </div>
    </>
  );
}
