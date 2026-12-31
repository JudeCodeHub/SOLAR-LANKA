import { Suspense } from "react";

import { MessagesView } from "@/components/dashboard/messages/MessagesView";

type Search = Promise<{ person?: string | string[] }>;

/** `?person=` opens one chat. Read inside Suspense so the page can still be prerendered. */
async function Messages({ searchParams }: { searchParams: Search }) {
  const { person } = await searchParams;
  return <MessagesView initialPerson={typeof person === "string" ? person : null} />;
}

export default function MessagesPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<p className="text-sm text-gray-500">Loading...</p>}>
      <Messages searchParams={searchParams} />
    </Suspense>
  );
}
