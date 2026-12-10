"use client";

import { ChevronsLeft } from "lucide-react";
import Link from "next/link";

import { NAV_ICONS } from "@/components/shell/nav-icons";
import { Button } from "@/components/ui/button";
import { type SidebarCategory, isActive } from "@/lib/navigation";
import { saveSidebarState, useSidebarState } from "@/lib/shell-state";
import { cn } from "@/lib/utils";
import { messages } from "@/messages";

const text = messages.shell;

/** The collapsible panel beside the rail: the links of whichever category the rail last opened. Renders nothing when closed or when the stored category no longer has more than one page. */
export function SidebarPanel({ categories, pathname }: { categories: readonly SidebarCategory[]; pathname: string }) {
  const state = useSidebarState();
  const category = categories.find((candidate) => candidate.id === state.activeCategory && candidate.items.length > 1);

  if (!state.panelOpen || !category) return null;

  return (
    <aside className="sticky top-2 flex h-[calc(100svh-1rem)] w-72 shrink-0 flex-col rounded-lg border border-line bg-surface" data-sidebar-panel>
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4">
        <h2 className="truncate text-sm font-semibold text-ink">{category.label}</h2>
        <Button variant="ghost" size="icon" aria-label={text.closePanel} title={text.closePanel} onClick={() => saveSidebarState({ ...state, panelOpen: false })}>
          <ChevronsLeft aria-hidden className="size-4" />
        </Button>
      </div>
      <nav aria-label={category.label} className="min-h-0 flex-1 overflow-y-auto p-2">
        <ul className="flex flex-col gap-1">
          {category.items.map((entry) => {
            const Icon = NAV_ICONS[entry.id];
            const current = isActive(entry.href, pathname);
            return (
              <li key={entry.id}>
                <Link
                  href={entry.href}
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
      </nav>
    </aside>
  );
}
