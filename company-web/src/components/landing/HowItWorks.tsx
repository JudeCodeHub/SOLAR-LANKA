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

export function HowItWorks() {
  return (
    <section className="bg-gray-50 px-4 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-5xl">
        <h2 className="mb-12 text-center text-2xl font-semibold text-gray-900 sm:text-3xl">
          How it works
        </h2>
        <div className="grid gap-10 sm:grid-cols-3">
          {steps.map(({ number, title, description }) => (
            <div key={number} className="text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-600 text-lg font-bold text-white">
                {number}
              </div>
              <h3 className="mb-2 text-lg font-semibold text-gray-900">
                {title}
              </h3>
              <p className="text-sm leading-relaxed text-gray-600">
                {description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
