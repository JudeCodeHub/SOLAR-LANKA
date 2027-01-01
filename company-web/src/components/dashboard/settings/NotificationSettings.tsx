"use client";

import { Mail } from "lucide-react";
import { useCallback } from "react";
import { toast } from "sonner";

import { ApiError } from "@/lib/api/client";
import { readPreferences, readSentEmails, savePreferences, type EmailKind, type NotificationPreferences } from "@/lib/api/settings";
import { getAuthToken } from "@/lib/auth-client";

import { focus, Group, Pending, Row } from "./shared";
import { useSaved } from "./useSaved";

const GROUPS: { title: string; kinds: { kind: EmailKind; title: string }[] }[] = [
  {
    title: "Sales",
    kinds: [
      { kind: "request.submitted", title: "New request" },
      { kind: "quotation.accepted", title: "Quotation accepted" },
      { kind: "message.received", title: "New message" },
    ],
  },
  {
    title: "Work",
    kinds: [
      { kind: "installation.submitted", title: "Work sent for review" },
      { kind: "site_visit.completed", title: "Site visit reports" },
    ],
  },
];

const TITLES = new Map<string, string>(GROUPS.flatMap((group) => group.kinds.map((item) => [item.kind, item.title] as const)));

function Switch({ name, on, disabled, onClick }: { name: string; on: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={name} disabled={disabled} onClick={onClick} className={`block h-6 w-11 rounded-full p-0.5 transition-colors disabled:opacity-40 ${on ? "bg-[var(--brand-orange)]" : "bg-gray-300"} ${focus}`}>
      <span className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : ""}`} />
    </button>
  );
}

function RecentlySent() {
  const read = useCallback(() => readSentEmails(getAuthToken()), []);
  const { value, error, retry } = useSaved(read);

  return (
    <aside aria-label="Recently sent" className="flex flex-col gap-3 xl:sticky xl:top-24">
      <h2 className="text-sm font-semibold text-gray-900">Recently sent</h2>
      {!value ? (
        <Pending error={error} retry={retry} />
      ) : (
        <div className="rounded-2xl bg-[#fdf6ec] px-4">
          {value.length === 0 ? (
            <p className="py-4 text-sm text-gray-600">No emails yet</p>
          ) : (
            <ul>
              {value.map((item) => (
                <li key={item.id} className="flex items-center gap-3 border-b border-[#eadfd3] py-3 last:border-b-0">
                  <Mail aria-hidden className="h-4 w-4 shrink-0 text-gray-500" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-gray-900">{TITLES.get(item.kind) ?? "Account notice"}</span>
                    <span className="block text-xs text-gray-600">{new Date(item.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </aside>
  );
}

export function NotificationSettings() {
  const read = useCallback(() => readPreferences(getAuthToken()), []);
  const { value, setValue, error, retry } = useSaved(read);

  async function save(next: NotificationPreferences) {
    const before = value!;
    setValue(next);
    try {
      await savePreferences(next, getAuthToken());
    } catch (err) {
      setValue(before);
      toast.error(err instanceof ApiError ? err.message : "The choice could not be saved.");
    }
  }

  return (
    <div className="grid grid-cols-1 items-start gap-8 py-7 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-10">
      <div className="flex min-w-0 flex-col gap-6">
        {!value ? (
          <Pending error={error} retry={retry} />
        ) : (
          <>
            <div>
              <Row title="Email notifications" beside>
                <Switch name="Email notifications" on={value.emailEnabled} onClick={() => void save({ ...value, emailEnabled: !value.emailEnabled })} />
              </Row>
            </div>
            {GROUPS.map((group) => (
              <Group key={group.title} title={group.title}>
                {group.kinds.map(({ kind, title }) => {
                  const on = !value.mutedKinds.includes(kind);
                  return (
                    <Row key={kind} title={title} beside>
                      <Switch name={title} on={on && value.emailEnabled} disabled={!value.emailEnabled} onClick={() => void save({ ...value, mutedKinds: on ? [...value.mutedKinds, kind] : value.mutedKinds.filter((item) => item !== kind) })} />
                    </Row>
                  );
                })}
              </Group>
            ))}
          </>
        )}
      </div>
      <RecentlySent />
    </div>
  );
}
