"use client";

import { UserButton } from "@clerk/nextjs";
import { Bell, Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { Logo } from "@/components/brand/logo";
import { NAV_ICONS } from "@/components/shell/nav-icons";
import { SidebarPanel } from "@/components/shell/sidebar-panel";
import { SidebarRail } from "@/components/shell/sidebar-rail";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { type Persona, type SidebarCategory, isActive, locate } from "@/lib/navigation";
import { useUnreadCount } from "@/lib/notifications/hooks";
import { saveSidebarState, useSidebarState } from "@/lib/shell-state";
import { cn } from "@/lib/utils";
import { format, messages } from "@/messages";

const text = messages.shell;

/** The phone drawer's menu: every category as a small heading, its pages listed underneath. */
function MobileNavList({ categories, pathname, onNavigate }: { categories: readonly SidebarCategory[]; pathname: string; onNavigate: () => void }) {
  return (
    <div className="flex flex-col gap-5">
      {categories.map((category) => (
        <div key={category.id}>
          <p className="type-caption px-1 pb-1 tracking-widest text-ink-3 uppercase">{category.label}</p>
          <ul className="flex flex-col gap-1">
            {category.items.map((entry) => {
              const Icon = NAV_ICONS[entry.id];
              const current = isActive(entry.href, pathname);
              return (
                <li key={entry.id}>
                  <Link
                    href={entry.href}
                    onClick={onNavigate}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors motion-reduce:transition-none",
                      current ? "bg-orange-tint text-orange-text" : "text-ink-2 hover:bg-paper-2 hover:text-ink",
                    )}
                  >
                    {Icon ? <Icon aria-hidden className="size-4 shrink-0" /> : null}
                    <span className="truncate">{entry.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** The bell with the unread count, in the top strip. */
function NotificationsLink() {
  const unread = useUnreadCount();
  const count = unread.data ?? 0;
  return (
    <Button asChild variant="ghost" size="icon" className="relative" data-notifications-link>
      <Link href="/notifications" aria-label={count > 0 ? format(text.unread, { count }) : text.notifications}>
        <Bell aria-hidden />
        {count > 0 ? (
          <span aria-hidden className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-orange px-1 text-[0.6875rem] leading-5 font-semibold text-on-orange">
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </Link>
    </Button>
  );
}

/** The frame of every signed-in page: a fixed icon rail and a collapsible secondary panel on the left, and a slim top strip with where you are, the theme switch, notifications and your account. */
export function AppShell({ categories, persona, children }: { categories: readonly SidebarCategory[]; persona: Persona | null; children: React.ReactNode }) {
  const pathname = usePathname();
  const state = useSidebarState();
  const [drawer, setDrawer] = useState(false);
  const place = locate(pathname, categories);
  const listed = categories.filter((category) => !category.hidden);

  // The one place that keeps the rail and panel's highlighted category in step with the actual route: a direct navigation always retakes the highlight from whatever category was last opened by hand, for every category (not just multi-item ones), or the two drift apart and two icons stay lit at once.
  useEffect(() => {
    if (place && place.category.id !== state.activeCategory) {
      saveSidebarState({ panelOpen: state.panelOpen, activeCategory: place.category.id });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only pathname should retrigger this sync
  }, [pathname]);

  return (
    <div className="flex min-h-svh bg-paper" data-app-shell data-role-theme={persona ?? undefined}>
      <div className="hidden shrink-0 gap-2 p-2 pr-0 lg:flex">
        <SidebarRail categories={listed} pathname={pathname} />
        <SidebarPanel categories={listed} pathname={pathname} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-line bg-paper/85 px-4 backdrop-blur-md sm:px-6" data-app-topbar>
          <Sheet open={drawer} onOpenChange={setDrawer}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="border-line lg:hidden" aria-label={text.openMenu}>
                <Menu aria-hidden />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="overflow-y-auto" data-role-theme={persona ?? undefined}>
              <SheetHeader>
                <Logo height={28} className="text-ink" />
                <SheetTitle className="sr-only">{text.menuTitle}</SheetTitle>
                <SheetDescription className="sr-only">{text.menuDescription}</SheetDescription>
              </SheetHeader>
              <nav aria-label={text.sidebar} className="px-4 pb-6">
                <MobileNavList categories={listed} pathname={pathname} onNavigate={() => setDrawer(false)} />
              </nav>
            </SheetContent>
          </Sheet>
          <div className="flex-1" />
          {persona ? (
            <Badge variant="neutral" className="hidden sm:inline-flex" data-persona={persona}>
              {text.persona[persona]}
            </Badge>
          ) : null}
          <div className="hidden md:block">
            <ThemeToggle />
          </div>
          <NotificationsLink />
          <UserButton />
        </header>
        <main className="flex min-w-0 flex-1 flex-col">{children}</main>
      </div>
    </div>
  );
}
