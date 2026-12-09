import { cn } from "@/lib/utils";

// Copyright lines, worded by the owner; shown under the sign-in, home and signed-in pages.
export function SiteFooter({ className }: { className?: string }) {
  return (
    <footer className={cn("text-center text-xs leading-relaxed text-muted-foreground", className)}>
      <p>© 2026 TrendFlux Digital. All Rights Reserved.</p>
      <p>
        Developed &amp; Powered by{" "}
        <a
          href="https://trendflux.digital/founder"
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-sm font-medium text-foreground underline underline-offset-4 outline-hidden hover:text-primary focus-visible:ring-2 focus-visible:ring-primary"
        >
          Zahid Hasan Emon
        </a>
        .
      </p>
    </footer>
  );
}
