import { CalendarClock } from "lucide-react";

import { ComingSoon } from "@/components/dashboard/ComingSoon";

export default function SiteVisitsPage() {
  return <ComingSoon icon={CalendarClock} title="Site visits" description="Confirm or propose site visit times and assign a technician to each one." />;
}
