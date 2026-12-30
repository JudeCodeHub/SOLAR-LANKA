"use client";

import { Archive, CalendarClock, CircleCheck, CircleSlash, ListFilter, Megaphone, Pencil, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";

import { useConfirm } from "@/components/dashboard/ConfirmDialog";
import { useDashboard } from "@/components/dashboard/DashboardContext";
import { FilterDropdown } from "@/components/dashboard/FilterDropdown";
import { ApiError } from "@/lib/api/client";
import { archivePromotion, listPromotions, type Promotion, type PromotionStatus } from "@/lib/api/promotions";
import { getAuthToken } from "@/lib/auth-client";

import { periodText, PromotionCard, STATUS } from "./PromotionCard";
import { PromotionEditor } from "./PromotionEditor";

type Filter = PromotionStatus | "all";

const FILTERS = [
  { value: "all", label: "All", Icon: ListFilter },
  { value: "live", label: STATUS.live.label, Icon: CircleCheck },
  { value: "scheduled", label: STATUS.scheduled.label, Icon: CalendarClock },
  { value: "ended", label: STATUS.ended.label, Icon: CircleSlash },
  { value: "archived", label: STATUS.archived.label, Icon: Archive },
] as const;

const action = "flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-semibold text-gray-600 hover:bg-gray-100";

async function listAll(companyId: string) {
  const items: Promotion[] = [];
  for (;;) {
    const page = await listPromotions(companyId, getAuthToken(), { limit: 100, offset: items.length });
    items.push(...page.items);
    if (page.items.length === 0 || items.length >= page.total) return items;
  }
}

export function PromotionsView() {
  const { company } = useDashboard();
  const confirm = useConfirm();
  const [items, setItems] = useState<Promotion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  /** The offer in the editor; "new" for one not yet published. */
  const [editing, setEditing] = useState<Promotion | "new" | null>(null);

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    listAll(company.id)
      .then((result) => {
        if (cancelled) return;
        setItems(result);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load promotions.");
      });
    return () => {
      cancelled = true;
    };
  }, [company, reloadKey]);

  async function archive(promotion: Promotion) {
    const approved = await confirm({ title: "Archive promotion?", message: `"${promotion.title}" will no longer be offered.`, action: "Archive" });
    if (!approved) return;
    try {
      await archivePromotion(company!.id, promotion.id, getAuthToken());
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not archive the promotion.");
    }
  }

  if (!company || items === null) {
    if (error) return <p className="text-sm text-red-600">{error}</p>;
    return <p className="text-sm text-gray-500">Loading...</p>;
  }

  const needle = query.trim().toLowerCase();
  // Archived offers are kept out of the way until asked for.
  const visible = items.filter(
    (p) => (filter === "all" ? p.status !== "archived" : p.status === filter) && p.title.toLowerCase().includes(needle),
  );
  const create = (
    <button
      type="button"
      onClick={() => setEditing("new")}
      className="flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm"
      style={{ backgroundColor: "var(--brand-orange)" }}
    >
      <Plus className="h-4 w-4" />
      New promotion
    </button>
  );

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-2xl font-semibold text-gray-900">Promotions</h1>
        {items.length > 0 && (
          <>
            <label className="flex w-64 items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1.5 focus-within:border-orange-400">
              <Search className="h-4 w-4 text-gray-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by title"
                aria-label="Search promotions"
                className="w-full bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
              />
            </label>
            <FilterDropdown<Filter> heading="Status" options={FILTERS} value={filter} onChange={setFilter} />
            {create}
          </>
        )}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {items.length === 0 ? (
        <div className="flex min-h-[24rem] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-amber-200 bg-white/60 px-6 py-16 text-center">
          <Megaphone className="h-10 w-10" style={{ color: "var(--brand-orange)" }} />
          <h2 className="text-lg font-semibold text-gray-900">No promotions</h2>
          {create}
        </div>
      ) : visible.length === 0 ? (
        <p className="rounded-xl border border-gray-200 bg-white py-12 text-center text-sm text-gray-500">No matching promotions.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((p) => (
            <PromotionCard key={p.id} title={p.title} description={p.description} imageUrl={p.imageUrl} status={p.status} period={periodText(p.status, p.startsAt, p.endsAt)}>
              {p.status !== "archived" && (
                <>
                  <button type="button" onClick={() => setEditing(p)} className={action}>
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button type="button" onClick={() => void archive(p)} className={action}>
                    <Archive className="h-3.5 w-3.5" /> Archive
                  </button>
                </>
              )}
            </PromotionCard>
          ))}
        </div>
      )}

      {editing && (
        <PromotionEditor
          companyId={company.id}
          promotion={editing === "new" ? null : editing}
          onSaved={() => {
            setEditing(null);
            setReloadKey((k) => k + 1);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
