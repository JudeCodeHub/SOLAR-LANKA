import Image from "next/image";
import Link from "next/link";

const steps = [
  {
    number: "1",
    title: "Apply",
    description:
      "Sign up and register a draft company profile — name, district, and contact info.",
  },
  {
    number: "2",
    title: "Get approved",
    description:
      "We review your application. You'll see a pending-review status until a decision is made.",
  },
  {
    number: "3",
    title: "Go live",
    description:
      "Your dashboard unlocks — publish your profile, list products, and start answering enquiries.",
  },
];

function pexelsUrl(id: string) {
  return `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1200`;
}

export function HowItWorks() {
  return (
    <section id="how-it-works" className="bg-gray-50 px-4 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto flex max-w-6xl flex-col gap-12 md:flex-row md:items-center md:gap-16">
        <div className="md:w-5/12">
          <h2 className="mb-10 text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
            3 simple steps to your first customer
          </h2>
          <div className="flex flex-col gap-8">
            {steps.map(({ number, title, description }) => (
              <div key={number} className="flex gap-4">
                <span className="text-2xl font-bold text-gray-900">
                  {number}.
                </span>
                <div>
                  <h3 className="mb-1 text-base font-semibold text-gray-900">
                    {title}
                  </h3>
                  <p className="text-sm leading-relaxed text-gray-600">
                    {description}
                  </p>
                </div>
              </div>
            ))}
          </div>
          <Link
            href="/sign-up"
            className="mt-10 ml-25 inline-flex items-center rounded-full px-8 py-3 text-base font-semibold text-white shadow-sm"
            style={{ backgroundColor: "var(--brand-orange)" }}
          >
            Get started
          </Link>
        </div>

        <div className="md:w-7/12">
          <div className="relative mx-auto w-full max-w-[380px] py-6 pl-6">
            <div className="relative aspect-square overflow-hidden rounded-tl-lg rounded-tr-[2.5rem] rounded-br-[2.5rem] rounded-bl-[2.5rem]">
              <Image
                src={pexelsUrl("371900")}
                alt="A technician installing solar panels"
                fill
                sizes="380px"
                className="object-cover"
              />
            </div>

            <div className="absolute -top-2 left-0 w-52 rounded-xl border border-gray-100 bg-white p-3 shadow-lg sm:w-60">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-gray-900">
                  N. Perera
                </p>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                  New
                </span>
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Rooftop quote request
              </p>
            </div>

            <div className="absolute -bottom-2 right-0 w-52 rounded-xl border border-gray-100 bg-white p-3 shadow-lg sm:w-60">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                <p className="text-sm font-semibold text-gray-900">
                  Site visit
                </p>
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Thu, 10:00 AM · Scheduled
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
