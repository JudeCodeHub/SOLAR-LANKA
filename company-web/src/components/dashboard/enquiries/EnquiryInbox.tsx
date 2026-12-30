"use client";

import { Inbox, Search } from "lucide-react";
import Link from "next/link";
import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { ApiError } from "@/lib/api/client";
import { listEnquiries, type EnquiryListItem } from "@/lib/api/enquiries";
import { getAuthToken } from "@/lib/auth-client";

import { CustomerAvatar } from "./CustomerAvatar";
import { isWaiting, waitingFor } from "./enquiry-format";

const RefreshContext = createContext<() => void>(() => {});

/** Lets the open enquiry tell the list that something changed. */
export const useRefreshEnquiries = () => useContext(RefreshContext);

type Tab = "new" | "replying" | "accepted" | "closed";

const WIDE_SCREEN = "(min-width: 64rem)";

// A won job stays under Accepted even after the request is closed; a cancelled one does not.
const isWon = (item: EnquiryListItem) => item.accepted && item.status !== "cancelled";

const TABS: { id: Tab; label: string; matches: (item: EnquiryListItem) => boolean }[] = [
  { id: "new", label: "New", matches: isWaiting },
  { id: "replying", label: "In progress", matches: (i) => !i.accepted && i.status === "responding" },
  { id: "accepted", label: "Accepted", matches: isWon },
  { id: "closed", label: "Closed", matches: (i) => !isWon(i) && (i.status === "closed" || i.status === "cancelled") },
];

async function listAll(companyId: string) {
  const items: EnquiryListItem[] = [];
  let total = 0;
  do {
    const page = await listEnquiries(companyId, getAuthToken(), { limit: 100, offset: items.length });
    if (page.items.length === 0) break;
    items.push(...page.items);
    total = page.total;
  } while (items.length < total);
  return items;
}

export function EnquiryInbox({ children }: { children: React.ReactNode }) {
  const { company } = useDashboard();
  const router = useRouter();
  const selectedId = useSelectedLayoutSegment();
  const [items, setItems] = useState<EnquiryListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [tab, setTab] = useState<Tab>("new");
  const [query, setQuery] = useState("");

  const refresh = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    async function load() {
      try {
        const all = await listAll(company!.id);
        if (cancelled) return;
        setError(null);
        setNow(Date.now());
        setItems(all);
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load requests.");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [company, reloadKey]);

  const needle = query.trim().toLowerCase();
  function listFor(id: Tab) {
    const { matches } = TABS.find((t) => t.id === id)!;
    return (
      (items ?? [])
        .filter(matches)
        .filter((i) => !needle || `${i.customerName ?? ""} ${i.district} ${i.details}`.toLowerCase().includes(needle))
        // Whoever has waited longest comes first; other tabs stay newest first.
        .sort((a, b) => (id === "new" ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt)))
    );
  }

  /** Switching tabs also opens the first enquiry in that tab. */
  function openTab(id: Tab) {
    setTab(id);
    // Narrow screens show either the list or one enquiry, so opening one there would hide the tabs.
    if (!window.matchMedia(WIDE_SCREEN).matches) return;
    const first = listFor(id)[0];
    router.push(first ? `/dashboard/requests/${first.id}` : "/dashboard/requests", { scroll: false });
  }

  const visible = listFor(tab);
  const pending = (items ?? []).filter(isWaiting).length;
  const visibleIds = visible.map((i) => i.id).join(",");
  const loaded = items !== null;
  const openedOnLoad = useRef(false);
  const pane = useRef<HTMLDivElement>(null);

  // Each enquiry starts at its top.
  useEffect(() => {
    pane.current?.scrollTo({ top: 0 });
  }, [selectedId]);

  // When the page first loads with nothing selected, open the first enquiry in the list.
  useEffect(() => {
    if (!loaded || openedOnLoad.current) return;
    openedOnLoad.current = true;
    const first = visibleIds.split(",")[0];
    if (!selectedId && first && window.matchMedia(WIDE_SCREEN).matches) {
      router.replace(`/dashboard/requests/${first}`, { scroll: false });
    }
  }, [loaded, visibleIds, selectedId, router]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector("dialog[open]")) return;
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable=true]")) return;

      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const ids = visibleIds ? visibleIds.split(",") : [];
        if (ids.length === 0) return;
        event.preventDefault();
        const index = selectedId ? ids.indexOf(selectedId) : -1;
        const step = event.key === "ArrowDown" ? 1 : -1;
        const next = index === -1 ? 0 : Math.min(Math.max(index + step, 0), ids.length - 1);
        router.push(`/dashboard/requests/${ids[next]}`, { scroll: false });
      } else if (event.key === "Enter" && selectedId && !target.closest("a, button")) {
        const reply = document.getElementById("quotation");
        if (!reply) return;
        event.preventDefault();
        reply.scrollIntoView({ behavior: "smooth", block: "start" });
        reply.querySelector<HTMLElement>("button, input, textarea")?.focus({ preventScroll: true });
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visibleIds, selectedId, router]);

  if (!company || items === null) {
    if (error) return <p className="text-sm text-red-600">{error}</p>;
    return <p className="text-sm text-gray-500">Loading...</p>;
  }

  if (items.length === 0) {
    return (
      <div className="flex min-h-[28rem] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-amber-200 bg-white/60 px-6 py-16 text-center">
        <Inbox className="h-10 w-10" style={{ color: "var(--brand-orange)" }} />
        <div>
          <h1 className="mb-1.5 text-xl font-semibold text-gray-900">No requests received</h1>
          <p className="mx-auto max-w-md text-sm text-gray-600">
            Requests addressed to {company.name} are listed here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <RefreshContext.Provider value={refresh}>
      <div className="flex flex-col gap-4 lg:h-full">
        <h1 className="text-2xl font-semibold text-gray-900">
          Requests
          {/* Smaller than the heading, so the count does not compete with it. */}
          {pending > 0 && (
            <span className="ml-1.5 text-lg font-normal" style={{ color: "var(--brand-orange)" }}>
              (<span className="text-sm font-semibold">{pending} pending</span>)
            </span>
          )}
        </h1>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="grid items-start gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[22rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:items-stretch">
          <aside className={`flex flex-col gap-3 lg:min-h-0 ${selectedId ? "hidden lg:flex" : ""}`}>
            <div className="flex gap-1 rounded-full bg-white/80 p-1">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={tab === t.id}
                  onClick={() => openTab(t.id)}
                  className={`flex-auto whitespace-nowrap rounded-full px-2 py-1.5 text-[13px] font-semibold transition-colors ${
                    tab === t.id ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-amber-50"
                  }`}
                >
                  {t.label} <span className="tabular-nums opacity-70">{items.filter(t.matches).length}</span>
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 rounded-full border border-amber-200 bg-white px-4 py-2 focus-within:border-orange-400">
              <Search className="h-4 w-4 text-gray-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name, district or keyword"
                aria-label="Search requests"
                className="w-full bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
              />
            </label>

            <ul className="flex min-h-0 flex-col gap-2 overflow-y-auto lg:pb-4" data-no-scrollbar>
              {visible.map((item) => {
                const selected = item.id === selectedId;
                const age = waitingFor(item.createdAt, now);
                const late = isWaiting(item) && age.late;
                return (
                  <li key={item.id}>
                    <Link
                      href={`/dashboard/requests/${item.id}`}
                      scroll={false}
                      aria-current={selected ? "page" : undefined}
                      ref={selected ? (node) => node?.scrollIntoView({ block: "nearest" }) : undefined}
                      className={`block rounded-2xl border-2 p-3 transition-colors ${
                        selected ? "border-orange-400 bg-white" : "border-transparent bg-white/80 hover:border-amber-200"
                      }`}
                    >
                      <div className="flex gap-3">
                        <CustomerAvatar name={item.customerName ?? "Customer"} image={item.customerImage} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-gray-900">{item.customerName ?? "Customer"}</p>
                          <p className="mt-0.5 line-clamp-2 break-words text-sm text-gray-600">{item.details}</p>
                          <p className="mt-1 text-xs text-gray-500">
                            {[item.district, item.monthlyConsumptionKwh === null ? null : `${item.monthlyConsumptionKwh} kWh`]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                      </div>
                      <p className={`mt-2 text-right text-xs ${late ? "font-semibold text-red-600" : "text-gray-500"}`}>
                        {age.text === "under 1 hour" ? "Just now" : `${age.text} ago`}
                      </p>
                    </Link>
                  </li>
                );
              })}
              {visible.length === 0 && (
                <li className="rounded-2xl border border-dashed border-amber-200 px-4 py-8 text-center text-sm text-gray-500">
                  {needle ? "No matching requests." : "No requests in this category."}
                </li>
              )}
            </ul>
          </aside>

          <div ref={pane} data-no-scrollbar className={`min-w-0 lg:min-h-0 lg:overflow-y-auto lg:pb-6 ${selectedId ? "" : "hidden lg:block"}`}>
            {children}
          </div>
        </div>
      </div>
    </RefreshContext.Provider>
  );
}
