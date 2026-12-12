import { CheckIcon } from "./icons";

const points = [
  "Open marketplace — list your own products, no per-item approval delay",
  "Fast company vetting, not a bureaucratic review",
  "Built specifically for Sri Lanka's solar installers",
];

export function TrustStrip() {
  return (
    <section className="px-4 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:justify-center sm:gap-8">
          {points.map((point) => (
            <div key={point} className="flex items-start gap-2 sm:max-w-xs">
              <CheckIcon className="mt-0.5 h-5 w-5 flex-shrink-0 text-emerald-600" />
              <span className="text-sm text-gray-700">{point}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
