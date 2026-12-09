"use client";

import { ChevronsRight } from "lucide-react";
import Link from "next/link";

import { LogoMark } from "@/components/brand/logo";
import { CATEGORY_ICONS } from "@/components/shell/nav-icons";
import { type SidebarCategory, isActive, locate } from "@/lib/navigation";
import { saveSidebarState, useSidebarState } from "@/lib/shell-state";
import { cn } from "@/lib/utils";
import { format, messages } from "@/messages";

const text = messages.shell;

/** The fixed icon rail: a category with one page is a direct link; a category with several opens the secondary panel beside it. Always visible on desktop, at a constant width. */
export function SidebarRail({ categories, pathname }: { categories: readonly SidebarCategory[]; pathname: string }) {
  const state = useSidebarState();
  const place = locate(pathname, categories);

  return (
    <aside className="sticky top-2 flex h-[calc(100svh-1rem)] w-[4.75rem] shrink-0 flex-col rounded-lg border border-line bg-surface" data-sidebar-rail>
      {!state.panelOpen ? (
        <div className="flex h-14 shrink-0 items-center justify-center border-b border-line">
          <button
            type="button"
            aria-label={text.openPanel}
            title={text.openPanel}
            onClick={() => saveSidebarState({ ...state, panelOpen: true })}
            className="grid size-9 place-items-center rounded-lg text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink motion-reduce:transition-none"
          >
            <ChevronsRight aria-hidden className="size-4" />
          </button>
        </div>
      ) : null}
      <nav aria-label={text.sidebar} className="flex flex-1 flex-col items-center gap-1 overflow-y-auto py-3">
        <Link href="/dashboard" aria-label={messages.app.name} className="mb-2 grid size-9 place-items-center rounded-lg text-ink transition-colors hover:bg-paper-2">
          <LogoMark size={24} />
        </Link>
        {categories.map((category) => {
          const CategoryIcon = CATEGORY_ICONS[category.id];
          const single = category.items.length === 1 ? category.items[0] : undefined;
          const here = place?.category.id === category.id;
          const iconClasses = cn(
            "grid size-9 place-items-center rounded-lg transition-colors motion-reduce:transition-none",
            here ? "bg-orange-tint text-orange-text" : "text-ink-2 group-hover:bg-paper-2 group-hover:text-ink",
          );
          const icon = CategoryIcon ? <CategoryIcon aria-hidden className="size-4" /> : null;
          return (
            <div key={category.id} className="group flex flex-col items-center gap-1 px-1 py-1">
              {single ? (
                <Link
                  href={single.href}
                  title={category.label}
                  aria-label={category.label}
                  aria-current={isActive(single.href, pathname) ? "page" : undefined}
                  className="flex flex-col items-center gap-1 text-ink-2"
                >
                  <span className={iconClasses}>{icon}</span>
                  <span className="max-w-[4rem] truncate text-[0.6875rem] font-medium">{category.label}</span>
                </Link>
              ) : (
                <button
                  type="button"
                  title={category.label}
                  aria-label={format(text.openCategory, { category: category.label })}
                  aria-current={here ? "true" : undefined}
                  className="flex flex-col items-center gap-1 text-ink-2"
                  onClick={() => saveSidebarState({ panelOpen: true, activeCategory: category.id })}
                >
                  <span className={iconClasses}>{icon}</span>
                  <span className="max-w-[4rem] truncate text-[0.6875rem] font-medium">{category.label}</span>
                </button>
              )}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
