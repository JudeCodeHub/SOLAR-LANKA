"use client";

import { ArrowLeft, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { useDashboard } from "@/components/dashboard/DashboardContext";
import { CustomerAvatar } from "@/components/dashboard/enquiries/CustomerAvatar";
import { secondary } from "@/components/dashboard/site-visits/labels";
import { dayKey, timeOf } from "@/components/dashboard/site-visits/time";
import { ApiError } from "@/lib/api/client";
import { getThread, listChatPeople, type ChatKind, type ChatPerson, type Thread } from "@/lib/api/messages";
import { getAuthToken } from "@/lib/auth-client";

import { Chat } from "./Chat";
import { JobDetails, summaryOf } from "./JobPanel";

/** How often the open chat and the list of people are read again. */
const THREAD_EVERY = 4000;
const PEOPLE_EVERY = 10_000;

/** Tells the sidebar to check its unread mark now. */
export const READ_EVENT = "messages-read";

const TABS: { value: ChatKind; label: string }[] = [
  { value: "customer", label: "Customers" },
  { value: "technician", label: "Technicians" },
];

/** Runs now, then again a while after each run has finished. */
function usePolling(work: (stopped: () => boolean) => Promise<void>, every: number) {
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const run = async () => {
      await work(() => stopped);
      if (!stopped) timer = setTimeout(run, every);
    };
    void run();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [work, every]);
}

/** Today shows the time; earlier days show the date. */
const listTime = (value: string) =>
  dayKey(value) === dayKey(new Date()) ? timeOf(value) : new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Colombo" });

export function MessagesView({ initialPerson }: { initialPerson: string | null }) {
  const { company } = useDashboard();
  if (!company) return <p className="text-sm text-gray-500">Loading...</p>;
  return <Inbox companyId={company.id} initialPerson={initialPerson} />;
}

function Inbox({ companyId, initialPerson }: { companyId: string; initialPerson: string | null }) {
  const [kind, setKind] = useState<ChatKind>("customer");
  const [people, setPeople] = useState<{ kind: ChatKind; items: ChatPerson[] } | null>(null);
  const [selected, setSelected] = useState<string | null>(initialPerson);
  const [thread, setThread] = useState<Thread | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState(false);

  const loadPeople = useCallback(
    async (stopped: () => boolean) => {
      try {
        const items = await listChatPeople(companyId, kind, getAuthToken());
        if (!stopped()) setPeople({ kind, items });
      } catch (err) {
        if (!stopped()) setError(err instanceof ApiError ? err.message : "Could not load messages.");
      }
    },
    [companyId, kind],
  );
  usePolling(loadPeople, PEOPLE_EVERY);

  const loadThread = useCallback(
    async (stopped: () => boolean) => {
      if (!selected) return;
      try {
        const found = await getThread(companyId, selected, getAuthToken());
        if (stopped()) return;
        setThread(found);
        setKind(found.kind);
        setError(null);
        window.dispatchEvent(new Event(READ_EVENT));
        setPeople((current) => current && { ...current, items: current.items.map((person) => (person.personId === selected ? { ...person, unread: false } : person)) });
      } catch (err) {
        if (!stopped()) setError(err instanceof ApiError ? err.message : "Could not load this chat.");
      }
    },
    [companyId, selected],
  );
  usePolling(loadThread, THREAD_EVERY);

  const needle = query.trim().toLowerCase();
  const listed = people?.kind === kind ? people.items : null;
  const visible = listed?.filter((person) => person.name.toLowerCase().includes(needle)) ?? [];
  const open = thread?.personId === selected ? thread : null;

  // On wide screens the top and bottom edges match the sidebar, which is centred in the window.
  return (
    <div
      className="flex h-[calc(100dvh-13rem)] min-h-[22rem] flex-col md:h-[calc(100dvh-11rem)] md:min-h-[28rem] gap-2 lg:mt-(--top) lg:h-[min(var(--dock-height,824px),calc(100dvh-81px-var(--top)))] lg:[--top:max(8px,calc((100dvh+12px-var(--dock-height,824px))/2-73px))]"
      data-page-no-scrollbar
    >
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm md:grid-cols-[18rem_minmax(0,1fr)] xl:grid-cols-[21rem_minmax(0,1fr)]">
        <section aria-label="People" className={`min-h-0 flex-col border-gray-200 md:flex md:border-r ${selected ? "hidden" : "flex"}`}>
          <div className="flex flex-col gap-3 p-3">
            <h1 className="px-1 text-xl font-semibold text-gray-900">Inbox</h1>
            <div className="flex rounded-full bg-gray-100 p-1" role="group" aria-label="Chats with">
              {TABS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  aria-pressed={kind === tab.value}
                  onClick={() => {
                    if (tab.value === kind) return;
                    setKind(tab.value);
                    setSelected(null);
                    setThread(null);
                    setError(null);
                  }}
                  className={`flex-1 rounded-full px-3 py-1.5 text-sm font-semibold ${kind === tab.value ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900"}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 rounded-full border border-gray-200 px-3.5 py-2 focus-within:border-orange-400">
              <Search className="h-4 w-4 text-gray-400" aria-hidden />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search chats by name" className="w-full bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none" />
            </label>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto" data-no-scrollbar>
            {visible.map((person) => (
              <li key={person.personId}>
                <button
                  type="button"
                  aria-current={person.personId === selected ? "true" : undefined}
                  onClick={() => {
                    setError(null);
                    setSelected(person.personId);
                  }}
                  className={`flex w-full items-center gap-3 border-l-[3px] py-2.5 pr-3 pl-3 text-left focus-visible:bg-orange-50 focus-visible:outline-none ${person.personId === selected ? "border-orange-500 bg-orange-50" : "border-transparent hover:bg-gray-50"}`}
                >
                  <CustomerAvatar name={person.name} image={null} size="h-10 w-10" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={`truncate text-sm text-gray-900 ${person.unread ? "font-bold" : "font-medium"}`}>{person.name}</span>
                      {person.lastAt && <span className="shrink-0 text-[11px] text-gray-500">{listTime(person.lastAt)}</span>}
                    </span>
                    <span className="flex items-center justify-between gap-2">
                      <span className={`truncate text-xs ${person.unread ? "font-semibold text-gray-800" : "text-gray-500"}`}>{person.lastMessage}</span>
                      {person.unread && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-orange-500">
                          <span className="sr-only">Unread</span>
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              </li>
            ))}
            {listed && visible.length === 0 && <li className="px-3 py-8 text-center text-sm text-gray-500">{listed.length ? "No matching records" : kind === "customer" ? "No customers" : "No technicians"}</li>}
            {!listed && <li className="px-3 py-8 text-center text-sm text-gray-500">Loading...</li>}
          </ul>
        </section>

        <section aria-label="Chat" className={`min-h-0 min-w-0 flex-col bg-gray-50 md:flex ${selected ? "flex" : "hidden"}`}>
          {!selected && <p className="m-auto text-sm text-gray-500">No chat selected</p>}
          {selected && !open && !error && <p className="m-auto text-sm text-gray-500">Loading...</p>}
          {error && (
            <p role="alert" className={`px-4 py-2 text-sm text-red-600 ${open ? "" : "m-auto"}`}>
              {error}
            </p>
          )}
          {open && (
            <>
              <div className="flex items-center gap-3 border-b border-gray-200 bg-white px-4 py-3">
                <button type="button" onClick={() => setSelected(null)} aria-label="Back to people" className="rounded-full p-1 text-gray-500 hover:bg-gray-50 md:hidden">
                  <ArrowLeft className="h-4 w-4" aria-hidden />
                </button>
                <CustomerAvatar name={open.name} image={null} size="h-10 w-10" />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-sm font-semibold text-gray-900">{open.name}</h2>
                  <p className="truncate text-xs text-gray-500">{summaryOf(open)}</p>
                </div>
                <button type="button" aria-haspopup="dialog" onClick={() => setDetails(true)} className={`${secondary} shrink-0 rounded-full`}>
                  {open.kind === "customer" ? "Job details" : "Booked visits"}
                </button>
              </div>
              <Chat key={open.personId} companyId={companyId} thread={open} onSent={setThread} />
            </>
          )}
        </section>
      </div>

      {details && open && <JobDetails thread={open} onClose={() => setDetails(false)} />}
    </div>
  );
}
