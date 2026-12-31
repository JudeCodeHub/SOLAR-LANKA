import { StepStack, type Step } from "./StepStack";

const items = [
  { title: "Enquiry", line: "Customer requests arrive in one inbox, ready for your team to respond." },
  { title: "Quotation", line: "Prepare itemised quotations, send revisions and track acceptance." },
  { title: "Installation", line: "Technicians submit proof photos and your office approves each stage." },
  { title: "Payment", line: "Record part payments and issue receipts against one customer account." },
  { title: "Service visit", line: "Schedule visits, assign technicians and keep the customer informed." },
];

const steps: Step[] = items.map((item, i) => ({
  label: `Stage ${i + 1} of ${items.length}: ${item.title}. ${item.line}`,
  content: <StageCard number={i + 1} {...item} />,
}));

// Coloured through the --step-* variables, so the copy filled with light turns white on orange.
function StageCard({ number, title, line }: { number: number; title: string; line: string }) {
  return (
    <div className="h-full w-full bg-[var(--step-bg,#fff)] text-[var(--step-ink,#1d2023)] [container-type:size]">
      <div className="flex h-full flex-col px-[8cqw] pt-[11cqw] pb-[8cqw]">
        <span className="text-[30cqw] leading-[0.78] font-light tracking-[-0.07em] text-[var(--step-accent,#e8590c)]">
          {String(number).padStart(2, "0")}
        </span>
        <span className="mt-auto text-[9cqw] leading-[1.02] font-medium tracking-[-0.035em]">{title}</span>
        <span className="mt-[2.5cqw] text-[4.8cqw] leading-[1.4] text-[var(--step-mute,#60646a)]">{line}</span>
        <span className="mt-[7cqw] flex gap-[1.6cqw]">
          {items.map((item, i) => (
            <span
              key={item.title}
              className="h-[1.1cqw] flex-1 rounded-full"
              style={{
                background: i < number ? "var(--step-accent, #e8590c)" : "var(--step-track, rgba(29,32,35,0.1))",
              }}
            />
          ))}
        </span>
      </div>
    </div>
  );
}

export function HowItWorks() {
  return (
    <section id="how-it-works" className="bg-[#1a0e08] text-white">
      <h2 className="sr-only">How it works</h2>
      <StepStack
        steps={steps}
        marquee="How it works"
        length={3.5}
        tint="#e8590c"
        className="motion-reduce:hidden"
        marqueeClassName="text-[clamp(4rem,9vw,9rem)] leading-none font-light tracking-[-0.04em] text-white/90"
      >
        <div className="absolute inset-x-[-20%] bottom-0 h-[70svh] bg-[radial-gradient(50%_60%_at_50%_100%,rgba(255,106,26,0.45),rgba(255,106,26,0.12)_50%,transparent_80%)]" />
      </StepStack>
      {/* With reduced motion, the stages are simply laid out side by side. */}
      <div className="mx-auto hidden min-h-svh max-w-[1216px] content-center px-6 py-16 motion-reduce:grid">
        <p aria-hidden="true" className="mb-10 text-4xl font-light tracking-tight">
          How it works
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {steps.map((step) => (
            <div key={step.label} className="aspect-[1/1.12] overflow-hidden rounded-3xl">
              {step.content}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
