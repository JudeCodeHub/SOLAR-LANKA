export const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-orange)]";
export const field = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-100 disabled:bg-gray-50 disabled:text-gray-600";
export const label = "text-sm font-medium text-gray-700";
/** A settings row: its name on the left, a field of a sensible width on the right. */
export const row = "grid grid-cols-1 items-center gap-1.5 border-b border-[#f5ede3] py-3 last:border-b-0 sm:grid-cols-[11rem_minmax(0,24rem)] sm:gap-6";
/** Keeps anything without a name of its own under the fields. */
export const inset = "sm:pl-[12.5rem]";
/** Buttons end where the fields end. */
export const actions = "flex flex-wrap items-center justify-end gap-4 pt-3 sm:max-w-[36.5rem]";
export const save = `w-fit rounded-full bg-[var(--brand-orange)] px-5 py-2 text-sm font-semibold text-gray-950 transition-[scale,opacity] active:scale-[0.97] disabled:opacity-50 ${focus}`;

export function Pending({ error, retry }: { error: string | null; retry: () => void }) {
  if (!error) return <p className="text-sm text-gray-600">Loading</p>;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
      <span className="text-red-700">{error}</span>
      <button type="button" onClick={retry} className={`font-semibold text-orange-700 hover:underline ${focus}`}>
        Retry
      </button>
    </div>
  );
}

/** `beside` keeps a small control, such as a switch, next to its name on a phone. */
export function Row({ title, htmlFor, top, beside, children }: { title: string; htmlFor?: string; top?: boolean; beside?: boolean; children: React.ReactNode }) {
  const Name = htmlFor ? "label" : "span";
  return (
    <div className={`${row} ${top ? "items-start" : ""} ${beside ? "max-sm:grid-cols-[1fr_auto]" : ""}`}>
      <Name htmlFor={htmlFor} className={`${label} ${top ? "sm:pt-2" : ""}`}>
        {title}
      </Name>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-[#f0e7dc] pb-6 last:border-b-0 last:pb-0">
      <h2 className="pb-1 text-base font-semibold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}
