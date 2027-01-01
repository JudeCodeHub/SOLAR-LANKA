"use client";

import { Eye, EyeOff, Lock } from "lucide-react";
import { useEffect, useId, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { authClient } from "@/lib/auth-client";

import { Devices } from "./Devices";
import { actions, field, focus, Group, inset, Row, save } from "./shared";

function NameForm({ name, email }: { name: string; email: string }) {
  const nameId = useId();
  const [value, setValue] = useState(name);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const { error } = await authClient.updateUser({ name: value.trim() });
    setBusy(false);
    if (error) toast.error(error.message ?? "The name could not be saved.");
    else toast.success("Name saved");
  }

  return (
    <form onSubmit={(event) => void submit(event)}>
      <Row title="Name" htmlFor={nameId}>
        <input id={nameId} required maxLength={120} autoComplete="name" value={value} onChange={(e) => setValue(e.target.value)} className={field} />
      </Row>
      <Row title="Email address">
        <p className="flex items-center gap-2 py-2 text-sm text-gray-600">
          <span className="min-w-0 truncate">{email}</span>
          <Lock aria-label="Cannot be changed" className="h-3.5 w-3.5 shrink-0 text-gray-400" />
        </p>
      </Row>
      <div className={actions}>
        <button type="submit" disabled={busy || !value.trim() || value.trim() === name} className={save}>
          Save
        </button>
      </div>
    </form>
  );
}

function PasswordRow({ title, value, onChange, fresh }: { title: string; value: string; onChange: (value: string) => void; fresh?: boolean }) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <Row title={title} htmlFor={id}>
      <div className="relative">
        <input id={id} type={shown ? "text" : "password"} required minLength={fresh ? 8 : undefined} autoComplete={fresh ? "new-password" : "current-password"} value={value} onChange={(e) => onChange(e.target.value)} className={`${field} pr-10`} />
        <button type="button" aria-label={`Show ${title.toLowerCase()}`} aria-pressed={shown} onClick={() => setShown(!shown)} className={`absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-gray-500 hover:text-gray-900 ${focus}`}>
          <Icon aria-hidden className="h-4 w-4" />
        </button>
      </div>
    </Row>
  );
}

/** A rough guide to how hard the new password is to guess. */
function strengthOf(password: string) {
  const score = [password.length >= 8, password.length >= 12, /[a-z]/.test(password) && /[A-Z]/.test(password), /\d/.test(password) || /[^A-Za-z0-9]/.test(password)].filter(Boolean).length;
  return { score, name: ["Weak", "Weak", "Fair", "Good", "Strong"][score] };
}

function PasswordForm({ onChanged }: { onChanged: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (next !== repeat) return setError("The new passwords do not match.");
    setBusy(true);
    setError(null);
    const result = await authClient.changePassword({ currentPassword: current, newPassword: next, revokeOtherSessions: true });
    setBusy(false);
    if (result.error) return setError(result.error.message ?? "The password could not be changed.");
    setCurrent("");
    setNext("");
    setRepeat("");
    toast.success("Password changed");
    onChanged();
  }

  return (
    <form onSubmit={(event) => void submit(event)}>
      <PasswordRow title="Current password" value={current} onChange={setCurrent} />
      <PasswordRow title="New password" value={next} onChange={setNext} fresh />
      {next && (
        <div className={inset}>
          <div className="flex max-w-96 items-center gap-3 pt-2">
            <div aria-hidden className="flex flex-1 gap-1">
              {[1, 2, 3, 4].map((step) => (
                <span key={step} className={`h-1.5 flex-1 rounded-full ${step <= strengthOf(next).score ? "bg-[var(--brand-orange)]" : "bg-[#f1e6d9]"}`} />
              ))}
            </div>
            <span className="w-14 text-xs font-semibold text-gray-700">{strengthOf(next).name}</span>
          </div>
        </div>
      )}
      <PasswordRow title="Confirm password" value={repeat} onChange={setRepeat} fresh />
      <div className={actions}>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className={save}>
          Change password
        </button>
      </div>
    </form>
  );
}

export function AccountSettings() {
  const { data: session } = authClient.useSession();
  // An account made with Google has no password of its own to change.
  const [hasPassword, setHasPassword] = useState(false);
  // Changing the password ends the other sessions, so the list is read again.
  const [changes, setChanges] = useState(0);

  useEffect(() => {
    void authClient.listAccounts().then(({ data }) => setHasPassword(Array.isArray(data) && data.some((account) => account.providerId === "credential")));
  }, []);

  const user = session?.user;
  return (
    <div className="grid grid-cols-1 items-start gap-8 py-7 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-10">
      <div className="flex min-w-0 flex-col gap-6">
        {user ? <NameForm key={user.id} name={user.name} email={user.email} /> : <p className="text-sm text-gray-600">Loading</p>}
        {hasPassword && (
          <Group title="Password">
            <PasswordForm onChanged={() => setChanges((n) => n + 1)} />
          </Group>
        )}
      </div>
      <Devices key={changes} />
    </div>
  );
}
