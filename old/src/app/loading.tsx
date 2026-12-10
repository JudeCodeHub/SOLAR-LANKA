import { PageSkeleton } from "@/components/states/page-skeleton";

/** Shown while a page streams in; the header and footer stay in place. */
export default function Loading() {
  return <PageSkeleton variant="cards" />;
}
