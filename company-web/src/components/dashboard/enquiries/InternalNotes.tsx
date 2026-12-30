"use client";

import { Lock, SendHorizontal } from "lucide-react";
import { useEffect, useRef } from "react";

import type { EnquiryNote } from "@/lib/api/enquiries";

import { initials } from "./CustomerAvatar";

const formatStamp = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** The company's private timeline for one enquiry. Customers never see it. */
export function InternalNotes({
  notes,
  draft,
  busy,
  canAdd,
  onDraftChange,
  onAdd,
}: {
  notes: EnquiryNote[];
  draft: string;
  busy: boolean;
  canAdd: boolean;
  onDraftChange: (draft: string) => void;
  onAdd: () => void;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  const sendable = !busy && draft.trim() !== "";

  // The box starts as one line and grows with the text.
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${node.scrollHeight}px`;
  }, [draft]);

  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-gray-900">Internal notes</h2>
        <p className="flex items-center gap-1.5 text-xs text-gray-500">
          <Lock className="h-3.5 w-3.5" />
          Team only
        </p>
      </div>

      {notes.length === 0 ? (
        <p className="mt-3 text-sm text-gray-500">No notes recorded.</p>
      ) : (
        <ol className="mt-4">
          {notes.map((note) => {
            const author = note.authorName ?? "Team member";
            return (
              <li key={note.id} className="group relative flex gap-3 pb-4 last:pb-0">
                <span aria-hidden="true" className="absolute top-8 bottom-0 left-4 w-px bg-amber-200 group-last:hidden" />
                <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange-100 text-xs font-semibold text-orange-800">
                  {initials(author)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-gray-500">
                    <span className="font-semibold text-gray-900">{author}</span> · {formatStamp(note.createdAt)}
                  </p>
                  <p className="mt-0.5 text-sm break-words whitespace-pre-line text-gray-800">{note.body}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {canAdd && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (sendable) onAdd();
          }}
          className="mt-4 flex items-end gap-2 rounded-xl border border-gray-200 bg-white p-1.5 focus-within:border-orange-400 focus-within:ring-2 focus-within:ring-orange-100"
        >
          <textarea
            ref={box}
            rows={1}
            maxLength={4000}
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            onKeyDown={(e) => {
              // Enter adds the note; Shift and Enter starts a new line.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (sendable) onAdd();
              }
            }}
            placeholder="Add a note"
            aria-label="Add a note"
            className="max-h-40 min-w-0 flex-1 resize-none bg-transparent px-2.5 py-1.5 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!sendable}
            aria-label="Add note"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white disabled:opacity-40"
            style={{ backgroundColor: "var(--brand-orange)" }}
          >
            <SendHorizontal className="h-4 w-4" />
          </button>
        </form>
      )}
    </section>
  );
}
