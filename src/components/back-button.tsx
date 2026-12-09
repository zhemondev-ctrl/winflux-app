import { useCanGoBack, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

// Returns to the page the person came from; opened directly (no earlier page), goes to `fallback`.
export function BackButton({ label, fallback }: { label: string; fallback: string }) {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  return (
    <button
      type="button"
      onClick={() => (canGoBack ? router.history.back() : router.history.push(fallback))}
      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-medium text-foreground outline-hidden hover:bg-accent focus-visible:ring-2 focus-visible:ring-primary"
    >
      <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
      {label}
    </button>
  );
}

// Where Back leads when a signed-in page was opened directly.
export function backFallback(pathname: string): string {
  if (pathname.startsWith("/leads/") || pathname === "/pipeline") return "/leads";
  if (pathname === "/team") return "/calls";
  if (pathname === "/reports") return "/intelligence";
  return pathname === "/today" ? "/" : "/today";
}
