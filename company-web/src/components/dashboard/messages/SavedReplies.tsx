"use client";

import { MessageSquareText, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import { useConfirm } from "@/components/dashboard/ConfirmDialog";
import { field, primary, brand, secondary } from "@/components/dashboard/site-visits/labels";
import { ApiError } from "@/lib/api/client";
import { deleteReply, listSavedReplies, saveReply, type SavedReply } from "@/lib/api/saved-replies";
import { getAuthToken } from "@/lib/auth-client";

type Draft = { id?: string; title: string; body: string };

/** The list opens above the reply box, at its full width. */
export function SavedReplies({ companyId, onInsert, onClose }: { companyId: string; onInsert: (body: string) => void; onClose: () => void }) {
  const confirm = useConfirm();
  const [replies, setReplies] = useState<SavedReply[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listSavedReplies(companyId, getAuthToken())
      .then((items) => {
        if (!cancelled) setReplies(items);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Saved replies could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, [companyId, reloadKey]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setDraft(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The request could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(reply: SavedReply) {
    if (!(await confirm({ title: "Delete saved reply", message: `"${reply.title}" will be permanently removed.`, action: "Delete" }))) return;
    await run(() => deleteReply(companyId, reply.id, getAuthToken()));
  }

  return (
    <div
      className="absolute inset-x-0 bottom-full z-20 mb-1 max-h-80 overflow-y-auto rounded-md border border-gray-200 bg-white py-1 shadow-lg"
      data-no-scrollbar
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      {draft ? (
        <form
          className="flex flex-col gap-2 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => saveReply(companyId, draft, getAuthToken()));
          }}
        >
          <label className="text-xs text-gray-500">
            Title
            <input autoFocus required maxLength={80} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className={field} />
          </label>
          <label className="text-xs text-gray-500">
            Reply
            <textarea required rows={3} maxLength={2000} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} className={`${field} resize-none`} />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDraft(null)} className={secondary}>
              Cancel
            </button>
            <button type="submit" disabled={busy || !draft.title.trim() || !draft.body.trim()} className={primary} style={brand}>
              Save reply
            </button>
          </div>
        </form>
      ) : (
        <>
          <p className="px-3 pt-1.5 pb-0.5 text-[10px] font-semibold tracking-wider text-gray-400 uppercase">Saved replies</p>
          {replies === null && !error && <p className="px-3 py-1.5 text-xs text-gray-500">Loading...</p>}
          {replies?.length === 0 && <p className="px-3 py-1.5 text-xs text-gray-500">None saved</p>}
          {replies?.map((reply) => (
            <div key={reply.id} className="flex items-center hover:bg-orange-50">
              <button type="button" onClick={() => onInsert(reply.body)} className="flex min-w-0 flex-1 items-center gap-2 px-3 py-1.5 text-left text-xs focus-visible:bg-orange-50 focus-visible:outline-none">
                <MessageSquareText className="h-3.5 w-3.5 shrink-0 text-orange-500" aria-hidden />
                <span className="shrink-0 font-medium text-gray-900">{reply.title}</span>
                <span className="truncate text-gray-500">{reply.body}</span>
              </button>
              <button type="button" onClick={() => setDraft(reply)} aria-label={`Edit ${reply.title}`} className="p-1.5 text-gray-400 hover:text-gray-900">
                <Pencil className="h-3.5 w-3.5" aria-hidden />
              </button>
              <button type="button" disabled={busy} onClick={() => remove(reply)} aria-label={`Delete ${reply.title}`} className="mr-1 p-1.5 text-gray-400 hover:text-red-600">
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          ))}
          <button type="button" onClick={() => setDraft({ title: "", body: "" })} className="flex w-full items-center gap-2 border-t border-gray-100 px-3 py-1.5 text-left text-xs font-semibold text-gray-700 hover:bg-orange-50">
            <Plus className="h-3.5 w-3.5 text-orange-500" aria-hidden />
            Add saved reply
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="px-3 py-1.5 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
