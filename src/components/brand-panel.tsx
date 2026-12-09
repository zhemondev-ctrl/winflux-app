import markAsset from "@/assets/winflux-mark.png.asset.json";
import { ListChecks, PhoneCall, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";

const HIGHLIGHTS = [
  { icon: ListChecks, text: "Today's work, in the right order" },
  { icon: PhoneCall, text: "Every call ends with a next step" },
  { icon: TrendingUp, text: "No lead left without a follow-up" },
];

// Deep teal brand band: a short header on phones, a full side panel on wide screens.
// `heading` makes the tagline the page's main heading; `top` sits above the logo on phones.
export function BrandPanel({ heading = false, top }: { heading?: boolean; top?: ReactNode }) {
  const Tagline = heading ? "h1" : "p";
  return (
    <div className="relative overflow-hidden bg-ink px-5 pt-5 pb-16 text-ink-foreground lg:flex lg:flex-col lg:p-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-primary/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -left-20 size-72 rounded-full bg-spark/20 blur-3xl"
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 400 200"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 w-full text-primary/40"
      >
        <path
          d="M0 180 C 90 170, 130 110, 200 120 S 310 60, 400 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path
          d="M0 198 C 110 190, 150 150, 220 150 S 330 110, 400 70"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
          opacity="0.5"
        />
      </svg>
      {top ? <div className="relative mb-6 lg:hidden">{top}</div> : null}
      <div className="relative flex items-center gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-ink-foreground shadow-lg">
          <img src={markAsset.url} alt="" width={32} height={32} className="size-8" />
        </span>
        <p className="text-2xl font-semibold tracking-tight">WinFlux</p>
      </div>
      <div className="relative mt-5 lg:my-auto">
        <Tagline className="max-w-sm text-xl leading-snug font-semibold tracking-tight lg:text-4xl lg:leading-tight">
          Every Lead. Every Action. <span className="text-spark">Every Opportunity.</span>
        </Tagline>
        <ul className="mt-8 hidden gap-4 lg:grid">
          {HIGHLIGHTS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-sm text-ink-foreground/85">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-ink-foreground/10 text-primary">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              {text}
            </li>
          ))}
        </ul>
      </div>
      <p className="relative hidden text-xs text-ink-foreground/60 lg:block">
        Today · Leads · Calls · Intelligence · Command Center
      </p>
    </div>
  );
}
