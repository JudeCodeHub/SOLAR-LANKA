"use client";

import { Megaphone } from "lucide-react";
import { useEffect, useState } from "react";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { ApiError } from "@/lib/api/client";
import {
  archivePromotion,
  createPromotion,
  listPromotions,
  type Promotion,
} from "@/lib/api/promotions";
import { getAuthToken } from "@/lib/auth-client";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function PromotionsPage() {
  const { company } = useDashboard();
  const [items, setItems] = useState<Promotion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    async function load() {
      setError(null);
      try {
        const page = await listPromotions(company!.id, getAuthToken(), { limit: 50 });
        if (!cancelled) setItems(page.items);
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load promotions.");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [company, reloadKey]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!company) return;
    setFormError(null);
    setSubmitting(true);
    try {
      await createPromotion(
        company.id,
        {
          title: title.trim(),
          description: description.trim() ? description.trim() : null,
          imageUrl: null,
          startsAt: null,
          endsAt: null,
        },
        getAuthToken(),
      );
      setTitle("");
      setDescription("");
      setReloadKey((k) => k + 1);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not create the promotion.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleArchive(promotionId: string) {
    if (!company) return;
    try {
      await archivePromotion(company.id, promotionId, getAuthToken());
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not archive the promotion.");
    }
  }

  if (!company || items === null) {
    if (error) {
      return <p className="text-sm text-red-600">{error}</p>;
    }
    return <p className="text-sm text-gray-500">Loading...</p>;
  }

  const active = items.filter((p) => !p.isArchived);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold text-gray-900">Promotions</h1>
      <p className="max-w-2xl text-sm text-gray-600">
        Promotions you post here go live immediately on your public company profile — no review step, since a
        promotion is a commercial claim you&apos;re making, not a verified fact.
      </p>

      <form
        onSubmit={handleCreate}
        className="flex flex-col gap-3 rounded-2xl border border-white bg-white/90 p-5 shadow-sm"
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="promo-title" className="text-xs font-medium text-gray-600">
            Title
          </label>
          <input
            id="promo-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            maxLength={255}
            placeholder="e.g. Year-end 10% off installations"
            className="rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-[var(--brand-orange)] focus:outline-none"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="promo-description" className="text-xs font-medium text-gray-600">
            Description (optional)
          </label>
          <textarea
            id="promo-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
            rows={3}
            placeholder="Terms, validity, what's included..."
            className="rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-[var(--brand-orange)] focus:outline-none"
          />
        </div>
        {formError && <p className="text-xs text-red-600">{formError}</p>}
        <button
          type="submit"
          disabled={submitting || !title.trim()}
          className="self-start rounded-full px-4 py-2 text-sm font-semibold text-white transition-opacity disabled:opacity-50"
          style={{ backgroundColor: "var(--brand-orange)" }}
        >
          {submitting ? "Posting..." : "Post promotion"}
        </button>
      </form>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {active.length === 0 ? (
        <div className="flex min-h-[16rem] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-amber-200 bg-white/60 px-6 py-16 text-center">
          <div
            className="flex h-14 w-14 items-center justify-center rounded-full"
            style={{ backgroundColor: "color-mix(in srgb, var(--brand-orange) 15%, white)" }}
          >
            <Megaphone className="h-7 w-7" style={{ color: "var(--brand-orange)" }} />
          </div>
          <div>
            <h2 className="mb-1.5 text-lg font-semibold text-gray-900">No promotions yet</h2>
            <p className="mx-auto max-w-md text-sm text-gray-600">
              Post one above and it will show up on your public profile right away.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {active.map((promo) => (
            <div
              key={promo.id}
              className="flex items-start justify-between gap-4 rounded-2xl border border-white bg-white/90 p-5 shadow-sm"
            >
              <div>
                <p className="text-sm font-semibold text-gray-900">{promo.title}</p>
                {promo.description && <p className="mt-1 text-sm text-gray-600">{promo.description}</p>}
                <p className="mt-1 text-xs text-gray-500">Posted {formatDate(promo.createdAt)}</p>
              </div>
              <button
                type="button"
                onClick={() => handleArchive(promo.id)}
                className="shrink-0 rounded-full border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-600 transition-colors hover:border-red-200 hover:text-red-600"
              >
                Archive
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
