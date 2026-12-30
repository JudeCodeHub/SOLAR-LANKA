"use client";

import { ImagePlus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ApiError } from "@/lib/api/client";
import { uploadImage } from "@/lib/api/image-upload";
import { createPromotion, updatePromotion, type Promotion } from "@/lib/api/promotions";
import { getAuthToken } from "@/lib/auth-client";

import { offerDay, PromotionCard } from "./PromotionCard";

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

const field =
  "mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-100";

/** The calendar date in Sri Lanka, as YYYY-MM-DD. */
const day = (value: string | Date) => new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
const startOf = (date: string) => `${date}T00:00:00+05:30`;
const endOf = (date: string) => `${date}T23:59:59+05:30`;

export function PromotionEditor({
  companyId,
  promotion,
  onSaved,
  onClose,
}: {
  companyId: string;
  /** The offer being changed; absent for a new one. */
  promotion: Promotion | null;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [today] = useState(() => day(new Date()));
  const initialStart = promotion?.startsAt ? day(promotion.startsAt) : today;
  const initialEnd = promotion?.endsAt ? day(promotion.endsAt) : "";
  const [title, setTitle] = useState(promotion?.title ?? "");
  const [description, setDescription] = useState(promotion?.description ?? "");
  const [startDate, setStartDate] = useState(initialStart);
  const [endDate, setEndDate] = useState(initialEnd);
  const [picture, setPicture] = useState<{ file: File; preview: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const preview = picture?.preview ?? promotion?.imageUrl ?? null;
  const complete = title.trim() && preview && startDate && endDate;

  // Frees the previous preview when the picture changes or the form closes.
  useEffect(() => {
    if (!picture) return;
    return () => URL.revokeObjectURL(picture.preview);
  }, [picture]);

  function choose(file: File | undefined) {
    if (!file) return;
    if (!TYPES.includes(file.type) || file.size > MAX_BYTES) {
      setError("The picture must be a JPG, PNG or WEBP file of up to 5 MB.");
      return;
    }
    setError(null);
    setPicture({ file, preview: URL.createObjectURL(file) });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!complete) return;
    setBusy(true);
    setError(null);
    try {
      const token = getAuthToken();
      const imageUrl = picture ? await uploadImage("promotion_image", companyId, picture.file, token) : promotion!.imageUrl!;
      const text = { title: title.trim(), description: description.trim() || null };
      if (promotion) {
        await updatePromotion(
          companyId,
          promotion.id,
          {
            ...text,
            // Only what changed, so that an earlier date is not rejected as past.
            ...(picture && { imageUrl }),
            ...(startDate !== initialStart && { startsAt: startOf(startDate) }),
            ...(endDate !== initialEnd && { endsAt: endOf(endDate) }),
          },
          token,
        );
      } else {
        await createPromotion(
          companyId,
          { ...text, imageUrl, startsAt: startDate === today ? null : startOf(startDate), endsAt: endOf(endDate) },
          token,
        );
      }
      toast.success(promotion ? "Promotion updated" : "Promotion published");
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : "The promotion could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  const heading = promotion ? "Edit promotion" : "New promotion";

  return (
    <dialog
      ref={(node) => {
        if (node && !node.open) node.showModal();
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      aria-label={heading}
      className="m-auto max-h-[92dvh] w-[min(56rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-xl bg-white p-0 shadow-2xl backdrop:bg-gray-900/50"
    >
      <form onSubmit={(e) => void submit(e)} className="flex max-h-[92dvh] flex-col">
        <header className="flex items-center gap-3 border-b border-gray-200 px-5 py-3">
          <h2 className="text-base font-semibold text-gray-900">{heading}</h2>
          <button type="button" disabled={busy} onClick={onClose} aria-label="Close" className="ml-auto rounded-md p-1.5 hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="grid min-h-0 overflow-y-auto md:grid-cols-2" data-no-scrollbar>
          <div className="flex flex-col gap-3 p-5">
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-gray-300 py-4 text-sm font-semibold text-gray-700 focus-within:border-orange-400 hover:border-orange-300 hover:bg-orange-50">
              <ImagePlus className="h-5 w-5 text-orange-500" />
              {preview ? "Change picture" : "Upload picture"}
              <input type="file" accept={TYPES.join(",")} className="sr-only" onChange={(e) => choose(e.target.files?.[0])} />
            </label>
            <label className="text-xs text-gray-500">
              Title
              <input required maxLength={255} value={title} onChange={(e) => setTitle(e.target.value)} className={field} />
            </label>
            <label className="text-xs text-gray-500">
              Description (optional)
              <textarea rows={4} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} className={`${field} resize-none`} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-gray-500">
                Start date
                <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className={field} />
              </label>
              <label className="text-xs text-gray-500">
                End date
                <input type="date" required min={startDate > today ? startDate : today} value={endDate} onChange={(e) => setEndDate(e.target.value)} className={field} />
              </label>
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
          </div>

          <div className="bg-orange-50/60 p-5">
            <p className="mb-2 text-xs font-semibold text-gray-500">Preview</p>
            <PromotionCard
              title={title || "Title"}
              description={description || null}
              imageUrl={preview}
              status={startDate > today ? "scheduled" : "live"}
              period={startDate > today ? `Starts ${offerDay(startOf(startDate))}` : endDate ? `Ends ${offerDay(endOf(endDate))}` : "End date"}
            />
          </div>
        </div>

        <footer className="flex justify-end border-t border-gray-200 px-5 py-3">
          <button
            type="submit"
            disabled={busy || !complete}
            className="rounded-md px-5 py-2 text-sm font-semibold text-white disabled:opacity-40"
            style={{ backgroundColor: "var(--brand-orange)" }}
          >
            {busy ? "Saving…" : promotion ? "Save changes" : "Publish promotion"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
