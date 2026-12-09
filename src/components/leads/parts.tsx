import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { CalendarClock, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatWhen, isStage, STAGE_LABELS } from "@/lib/leads";
import { nextActionLabel, nextActionStatus } from "@/lib/next-action";
import { cn } from "@/lib/utils";

export const selectClass =
  "h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm text-foreground shadow-xs outline-hidden focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

export function Page({
  title,
  intro,
  action,
  children,
}: {
  title: string;
  intro?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="page">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight text-foreground md:text-3xl">
            {title}
          </h1>
          {intro ? <p className="mt-1 text-sm text-muted-foreground">{intro}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {children}
    </main>
  );
}

export function PageLoading({ label }: { label: string }) {
  return (
    <main className="page">
      <Skeleton className="h-8 w-48 rounded-lg" />
      <Loading label={label} />
    </main>
  );
}

// Shown instead of any lead screen when the signed-in person has no active membership.
export function NoWorkspace() {
  return (
    <Page title="No workspace access">
      <div className="mt-6 rounded-xl border border-dashed border-border p-8">
        <p className="font-medium text-foreground">
          Your account isn't an active member of a workspace.
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Leads are only shown to active workspace members, so nothing is displayed here. Ask your
          manager to add you. The call log, team and files are still available from the menu.
        </p>
      </div>
    </Page>
  );
}

// Placeholder rows while data arrives; the label is read out but not shown.
export function Loading({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" className="mt-6 grid gap-3">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-20 rounded-2xl" />
      <Skeleton className="h-20 rounded-2xl" />
      <Skeleton className="h-20 rounded-2xl opacity-60" />
    </div>
  );
}

export function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div role="alert" className="mt-6 rounded-xl border border-destructive/40 p-6">
      <p className="font-medium text-foreground">{what} couldn't be loaded.</p>
      <p className="mt-1 text-sm text-muted-foreground">Check your connection and try again.</p>
      <Button variant="outline" className="mt-4" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

export function Empty({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="mt-6 flex flex-col items-center rounded-2xl border border-dashed border-border bg-card/60 px-6 py-10 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
        <Inbox className="size-5" aria-hidden="true" />
      </span>
      <p className="mt-3 font-medium text-foreground">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{hint}</p>
    </div>
  );
}

export function StageBadge({ stage }: { stage: string }) {
  const label = isStage(stage) ? STAGE_LABELS[stage] : stage;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-medium",
        stage === "won" && "border-transparent bg-primary text-primary-foreground",
        stage === "lost" && "border-border bg-muted text-muted-foreground line-through",
        stage !== "won" &&
          stage !== "lost" &&
          "border-border bg-secondary text-secondary-foreground",
      )}
    >
      {label}
    </span>
  );
}

// The lead's next action and deadline; late ones stand out, very late ones read as escalated.
export function FollowUp({ at, action = "" }: { at: string | null; action?: string }) {
  const status = nextActionStatus(at, new Date());
  if (status === "none" || !at)
    return <span className="text-xs font-medium text-destructive">No next action</span>;
  const prefix =
    status === "escalated"
      ? "Escalated: "
      : status === "overdue"
        ? "Overdue: "
        : status === "today"
          ? "Due today: "
          : "";
  const late = status === "escalated" || status === "overdue";
  return (
    <span
      className={cn(
        "inline-flex min-w-0 items-center gap-1 text-xs",
        late
          ? "font-medium text-destructive"
          : status === "today"
            ? "font-medium text-foreground"
            : "text-muted-foreground",
      )}
    >
      <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">
        {prefix}
        {nextActionLabel(action)} · {formatWhen(new Date(at))}
      </span>
    </span>
  );
}

type RowLead = {
  id: string;
  full_name: string;
  phone_e164: string;
  stage: string;
  next_follow_up_at: string | null;
  next_action?: string;
};

export function LeadRow({ lead, detail }: { lead: RowLead; detail?: string }) {
  return (
    <li>
      <Link
        to="/leads/$leadId"
        params={{ leadId: lead.id }}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 p-4 outline-hidden hover:bg-accent/50 focus-visible:bg-accent/50"
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">{lead.full_name}</p>
          <p className="truncate text-sm text-muted-foreground">
            {lead.phone_e164}
            {detail ? ` · ${detail}` : ""}
          </p>
          <p className="mt-1">
            <FollowUp at={lead.next_follow_up_at} action={lead.next_action ?? ""} />
          </p>
        </div>
        <StageBadge stage={lead.stage} />
      </Link>
    </li>
  );
}
