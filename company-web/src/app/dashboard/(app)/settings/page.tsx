import { Suspense } from "react";

import { SettingsView } from "@/components/dashboard/settings/SettingsView";

type Search = Promise<Record<string, string | string[] | undefined>>;

async function Settings({ searchParams }: { searchParams: Search }) {
  const { tab } = await searchParams;
  return <SettingsView tab={typeof tab === "string" ? tab : null} />;
}

export default function SettingsPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense>
      <Settings searchParams={searchParams} />
    </Suspense>
  );
}
