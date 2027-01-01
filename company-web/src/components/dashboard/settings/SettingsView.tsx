import Link from "next/link";

import { AccountSettings } from "./AccountSettings";
import { CompanySettings } from "./CompanySettings";
import { NotificationSettings } from "./NotificationSettings";
import { ProfileHeader } from "./ProfileHeader";
import { QuotationSettings } from "./QuotationSettings";
import { focus } from "./shared";

const TABS = [
  { key: "company", title: "Company", Section: CompanySettings },
  { key: "account", title: "Account", Section: AccountSettings },
  { key: "notifications", title: "Notifications", Section: NotificationSettings },
  { key: "quotations", title: "Quotations", Section: QuotationSettings },
] as const;

/** The company's profile and every setting, on one page. The tab is kept in the address. */
export function SettingsView({ tab }: { tab: string | null }) {
  const open = TABS.find((item) => item.key === tab)?.key ?? "company";

  return (
    <div className="pb-24 md:pb-10" data-page-no-scrollbar>
      <div className="rounded-[1.75rem] border border-[#eadfd3] bg-white">
      <ProfileHeader />
      <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto border-b border-[#eadfd3] px-3 sm:px-5" data-no-scrollbar>
        {TABS.map(({ key, title }) => (
          <Link
            key={key}
            href={`/dashboard/settings?tab=${key}`}
            replace
            scroll={false}
            aria-current={open === key ? "page" : undefined}
            className={`shrink-0 border-b-2 px-2 py-2.5 text-[13px] font-semibold transition-colors sm:px-4 sm:text-sm ${open === key ? "border-[var(--brand-orange)] text-gray-900" : "border-transparent text-gray-600 hover:text-gray-900"} ${focus}`}
          >
            {title}
          </Link>
        ))}
      </nav>
      {/* Every tab stays in place, so unsaved typing is still there on return. */}
      {TABS.map(({ key, Section }) => (
        <div key={key} hidden={open !== key} className="px-5 sm:px-7">
          <Section />
        </div>
      ))}
      </div>
    </div>
  );
}
