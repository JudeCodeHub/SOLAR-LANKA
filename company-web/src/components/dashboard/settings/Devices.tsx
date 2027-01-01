"use client";

import { Monitor, Smartphone } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { useConfirm } from "@/components/dashboard/ConfirmDialog";
import { readDevices, signOutDevice, signOutOtherDevices } from "@/lib/api/settings";
import { getAuthToken } from "@/lib/auth-client";

import { focus, Pending } from "./shared";
import { useSaved } from "./useSaved";

const SHOWN = 5;

/** "Chrome on Linux", from what the browser says about itself. */
function deviceOf(agent: string) {
  const browser = [["Edg/", "Edge"], ["OPR/", "Opera"], ["Firefox/", "Firefox"], ["Chrome/", "Chrome"], ["Safari/", "Safari"]].find(([mark]) => agent.includes(mark))?.[1];
  const system = [["Android", "Android"], ["iPhone", "iPhone"], ["iPad", "iPad"], ["Windows", "Windows"], ["Mac OS", "macOS"], ["Linux", "Linux"]].find(([mark]) => agent.includes(mark))?.[1];
  const name = [browser, system].filter(Boolean).join(" on ");
  return { name: name || "Unknown device", handheld: /Android|iPhone|iPad|Mobile/.test(agent) };
}

const dateOf = (value: string) => new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** Where the account is signed in, with a way to end any other session. */
export function Devices() {
  const confirm = useConfirm();
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const read = useCallback(() => readDevices(getAuthToken()), []);
  const { value, error, retry } = useSaved(read);

  // This device first; the server already sends the rest newest first.
  const devices = value ? [...value].sort((a, b) => Number(b.current) - Number(a.current)) : [];

  async function end(run: () => Promise<void>, done: string) {
    setBusy(true);
    try {
      await run();
      toast.success(done);
    } catch {
      toast.error("The device could not be signed out.");
    } finally {
      setBusy(false);
      retry();
    }
  }

  async function endOthers() {
    if (await confirm({ title: "Sign out all other devices?", message: "Every session except this one will end.", action: "Sign out", cancel: "Cancel" })) {
      await end(() => signOutOtherDevices(getAuthToken()), "Other devices signed out");
    }
  }

  return (
    <aside aria-label="Signed-in devices" className="flex flex-col gap-3 xl:sticky xl:top-24">
      <h2 className="text-sm font-semibold text-gray-900">Signed-in devices</h2>
      {!value ? (
        <Pending error={error} retry={retry} />
      ) : (
        <div className="rounded-2xl bg-[#fdf6ec] px-4">
          <ul>
            {(all ? devices : devices.slice(0, SHOWN)).map((item) => {
              const { name, handheld } = deviceOf(item.userAgent ?? "");
              const Icon = handheld ? Smartphone : Monitor;
              return (
                <li key={item.id} className="flex items-center gap-3 border-b border-[#eadfd3] py-3 last:border-b-0">
                  <Icon aria-hidden className="h-4 w-4 shrink-0 text-gray-500" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-gray-900">{name}</span>
                    <span className="block text-xs text-gray-600">{item.current ? "This device" : `Signed in ${dateOf(item.createdAt)}`}</span>
                  </span>
                  {!item.current && (
                    <button type="button" disabled={busy} onClick={() => void end(() => signOutDevice(item.id, getAuthToken()), "Device signed out")} className={`text-xs font-semibold text-orange-700 hover:underline disabled:opacity-50 ${focus}`}>
                      Sign out
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {devices.length > SHOWN && (
        <button type="button" onClick={() => setAll(!all)} className={`w-fit text-xs font-semibold text-gray-700 hover:underline ${focus}`}>
          {all ? "Show fewer" : "Show all"}
        </button>
      )}
      {devices.length > 1 && (
        <button type="button" disabled={busy} onClick={() => void endOthers()} className={`w-fit rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50 ${focus}`}>
          Sign out all other devices
        </button>
      )}
    </aside>
  );
}
