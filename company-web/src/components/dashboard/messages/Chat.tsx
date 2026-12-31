"use client";

import { FileText, MessageSquareText, Paperclip, Send, X } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";

import { brand } from "@/components/dashboard/site-visits/labels";
import { addDays, dayKey, dayLabel, timeOf } from "@/components/dashboard/site-visits/time";
import { ApiError } from "@/lib/api/client";
import { getMessageFile, sendMessage, type ChatMessage, type Thread } from "@/lib/api/messages";
import { getAuthToken } from "@/lib/auth-client";

import { SavedReplies } from "./SavedReplies";

const TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const MAX_BYTES = 8 * 1024 * 1024;

const tool = "shrink-0 rounded-full p-2 text-gray-500 hover:bg-orange-50 hover:text-orange-600 focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:outline-none";

function dayName(value: string) {
  const day = dayKey(value);
  const today = dayKey(new Date());
  if (day === today) return "Today";
  return day === addDays(today, -1) ? "Yesterday" : dayLabel(value);
}

export function Chat({ companyId, thread, onSent }: { companyId: string; thread: Thread; onSent: (thread: Thread) => void }) {
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [showReplies, setShowReplies] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const newest = thread.messages.at(-1)?.id;

  // Stay at the latest message as messages arrive.
  useEffect(() => {
    const node = list.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [newest]);

  function choose(chosen: File | undefined) {
    if (!chosen) return;
    if (!TYPES.includes(chosen.type) || chosen.size > MAX_BYTES) {
      setError("Attach a JPG, PNG, WEBP or PDF file of up to 8 MB.");
      return;
    }
    setError(null);
    setFile(chosen);
  }

  async function send() {
    if (busy || (!text.trim() && !file)) return;
    setBusy(true);
    setError(null);
    try {
      onSent(await sendMessage(companyId, thread.personId, { body: text.trim(), file }, getAuthToken()));
      setText("");
      setFile(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The message could not be sent. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div ref={list} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-3 lg:px-8" data-no-scrollbar>
        {thread.messages.length === 0 && <p className="m-auto text-sm text-gray-500">No messages</p>}
        {/* A short chat rests at the bottom, next to the message bar. */}
        <ul className="mt-auto flex flex-col gap-2">
          {thread.messages.map((message, index) => {
            const ours = message.sender === "staff";
            const before = thread.messages[index - 1];
            const newDay = !before || dayKey(before.createdAt) !== dayKey(message.createdAt);
            return (
              <Fragment key={message.id}>
                {newDay && (
                  <li className="my-2 self-center rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-gray-600 shadow-sm">{dayName(message.createdAt)}</li>
                )}
                {message.sender === "system" ? (
                  <li className="my-1 flex items-center gap-3 text-xs text-gray-500">
                    <span className="h-px flex-1 bg-gray-200" aria-hidden />
                    <span className="max-w-md text-center break-words whitespace-pre-wrap">
                      <span className="sr-only">Automatic message: </span>
                      {message.body} <span className="whitespace-nowrap text-gray-400">{timeOf(message.createdAt)}</span>
                    </span>
                    <span className="h-px flex-1 bg-gray-200" aria-hidden />
                  </li>
                ) : (
                  <li
                    className={`flex max-w-[min(80%,34rem)] flex-col gap-1 rounded-2xl px-3.5 py-2 text-sm text-gray-900 ${
                      ours ? "self-end rounded-br-md bg-orange-100" : "self-start rounded-bl-md bg-white shadow-sm"
                    }`}
                  >
                    <span className="sr-only">{ours ? "Me" : thread.name}: </span>
                    {message.fileName && <Attachment companyId={companyId} personId={thread.personId} message={message} />}
                    {message.body && <p className="break-words whitespace-pre-wrap">{message.body}</p>}
                    <span className="self-end text-[10px] text-gray-500">{timeOf(message.createdAt)}</span>
                  </li>
                )}
              </Fragment>
            );
          })}
        </ul>
      </div>

      {/* The list sits outside the send form, because editing a reply has a form of its own. */}
      <div className="relative mx-3">
        {showReplies && (
          <SavedReplies
            companyId={companyId}
            onClose={() => setShowReplies(false)}
            onInsert={(body) => {
              setText((current) => (current.trim() ? `${current.trim()} ${body}` : body).slice(0, 2000));
              setShowReplies(false);
            }}
          />
        )}
      </div>

      <form
        className="px-3 pb-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {error && (
          <p role="alert" className="pb-2 text-sm text-red-600">
            {error}
          </p>
        )}
        <div className="rounded-3xl border border-gray-200 bg-white p-1.5 shadow-sm focus-within:border-orange-400">
          {file && (
            <p className="flex items-center gap-2 px-3 py-1 text-sm text-gray-700">
              <FileText className="h-4 w-4 shrink-0 text-orange-500" aria-hidden />
              <span className="truncate">{file.name}</span>
              <button type="button" onClick={() => setFile(null)} aria-label="Remove attachment" className={tool}>
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </p>
          )}
          <div className="flex items-end gap-1">
            <label className={`${tool} cursor-pointer focus-within:ring-2 focus-within:ring-orange-300`} title="Attach file">
              <Paperclip className="h-5 w-5" aria-hidden />
              <span className="sr-only">Attach file</span>
              <input
                type="file"
                accept={TYPES.join(",")}
                className="sr-only"
                onChange={(e) => {
                  choose(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <button type="button" aria-expanded={showReplies} aria-label="Saved replies" title="Saved replies" onClick={() => setShowReplies(!showReplies)} className={tool}>
              <MessageSquareText className="h-5 w-5" aria-hidden />
            </button>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                // Enter sends; Shift and Enter starts a new line.
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send();
                }
              }}
              maxLength={2000}
              rows={1}
              placeholder="Message"
              aria-label="Message"
              className="field-sizing-content max-h-32 min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
              data-no-scrollbar
            />
            <button
              type="submit"
              disabled={busy || (!text.trim() && !file)}
              aria-label={busy ? "Sending" : "Send"}
              title="Send"
              className="shrink-0 rounded-full p-2.5 text-white transition-transform duration-150 ease-out focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:outline-none active:scale-[0.97] disabled:opacity-40"
              style={brand}
            >
              <Send className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      </form>
    </>
  );
}

/** Files are private, so each is fetched with the session: photographs at once, documents on request. */
function Attachment({ companyId, personId, message }: { companyId: string; personId: string; message: ChatMessage }) {
  const image = message.fileType?.startsWith("image/");
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!image) return;
    let cancelled = false;
    let made: string | null = null;
    getMessageFile(companyId, personId, message.id, getAuthToken())
      .then((blob) => {
        if (cancelled) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [image, companyId, personId, message.id]);

  async function download() {
    setFailed(false);
    try {
      const blob = url ? null : await getMessageFile(companyId, personId, message.id, getAuthToken());
      const link = document.createElement("a");
      link.href = url ?? URL.createObjectURL(blob!);
      link.download = message.fileName!;
      link.click();
      // Left a moment for the browser to start the download.
      if (blob) setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <button type="button" onClick={() => void download()} aria-label={`Download ${message.fileName}`} className="flex max-w-full flex-col items-start gap-1 text-left">
        {image && url ? (
          // eslint-disable-next-line @next/next/no-img-element -- a private in-memory file, which next/image cannot load
          <img src={url} alt="" className="max-h-52 rounded-lg" />
        ) : (
          <span className="flex max-w-full items-center gap-2 font-medium">
            <FileText className="h-4 w-4 shrink-0 text-orange-500" aria-hidden />
            <span className="truncate">{message.fileName}</span>
          </span>
        )}
      </button>
      {failed && <span className="text-xs text-red-600">Could not load the file.</span>}
    </>
  );
}
