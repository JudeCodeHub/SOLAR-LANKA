import type { ComponentType, SVGProps } from "react";
import {
  MessageIcon,
  RouteIcon,
  StorefrontIcon,
  TeamIcon,
} from "./icons";

const features: Array<{
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  eyebrow: string;
  title: string;
  description: string;
}> = [
  {
    icon: StorefrontIcon,
    eyebrow: "Public profile & products",
    title: "Customers find you, not the other way around",
    description:
      "Once approved, your company gets a public profile with your services, products, and promotions — listed the moment you publish, no waiting on a second review.",
  },
  {
    icon: MessageIcon,
    eyebrow: "Enquiries & quoting",
    title: "Reply fast enough to win the job",
    description:
      "Every enquiry lands in one inbox. Draft, send, and revise quotations from the same place — no more digging through chat threads to remember what you offered.",
  },
  {
    icon: RouteIcon,
    eyebrow: "Site visits & installations",
    title: "One shared timeline from sale to switch-on",
    description:
      "Confirm site visit times, assign a technician, and track installation milestones — so when a customer asks for an update, the answer is already on the screen.",
  },
  {
    icon: TeamIcon,
    eyebrow: "Team & support",
    title: "Bring your technicians into the system",
    description:
      "Generate invite codes for your team, assign support cases to the right technician, and keep everyone working from the same job record.",
  },
];

export function FeatureAlternating() {
  return (
    <section className="px-4 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-6xl">
        <h2 className="mx-auto mb-16 max-w-2xl text-center text-2xl font-semibold text-gray-900 sm:text-3xl">
          Everything that used to live in spreadsheets and group chats, in
          one dashboard
        </h2>
        <div className="flex flex-col gap-16">
          {features.map(({ icon: FeatureIcon, eyebrow, title, description }, i) => (
            <div
              key={title}
              className={`flex flex-col items-center gap-8 md:flex-row md:gap-12 ${
                i % 2 === 1 ? "md:flex-row-reverse" : ""
              }`}
            >
              <div className="flex aspect-4/3 w-full items-center justify-center rounded-2xl border border-gray-200 bg-gray-50 md:w-1/2">
                <FeatureIcon className="h-20 w-20 text-amber-600" />
              </div>
              <div className="w-full md:w-1/2">
                <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-emerald-600">
                  {eyebrow}
                </p>
                <h3 className="mb-3 text-xl font-semibold text-gray-900 sm:text-2xl">
                  {title}
                </h3>
                <p className="text-base leading-relaxed text-gray-600">
                  {description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
