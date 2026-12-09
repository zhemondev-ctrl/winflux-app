import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowDownUp, CalendarClock, Search, TrendingUp } from "lucide-react";
import { useLang } from "@/components/lang";
import {
  Empty,
  LoadError,
  Loading,
  NoWorkspace,
  Page,
  PageLoading,
  selectClass,
} from "@/components/leads/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isReason, isResult, RESULTS } from "@/lib/call-report";
import { formatWhen } from "@/lib/leads";
import { membershipQuery, orgMembersQuery, reportsQuery } from "@/lib/leads.queries";
import { isChannel, nextActionLabel } from "@/lib/next-action";
import {
  REPORT_LIMIT,
  REPORT_PERIOD_LABELS,
  REPORT_PERIODS,
  reportFilters,
  reportMatches,
} from "@/lib/reports";
import { cn } from "@/lib/utils";

type Search = { period?: string; agent?: string; result?: string; sort?: string };
const KEYS = ["period", "agent", "result", "sort"] as const;

export const Route = createFileRoute("/_authenticated/reports")({
  validateSearch: (search: Record<string, unknown>): Search => {
    const out: Search = {};
    for (const key of KEYS) {
      const value = search[key];
      if (typeof value === "string" && value !== "") out[key] = value;
    }
    return out;
  },
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(membershipQuery(context.userId));
  },
  head: () => ({
    meta: [
      { title: "All reports — WinFlux" },
      { name: "description", content: "Every after-call report in one place, with filters." },
      { property: "og:title", content: "All reports — WinFlux" },
      {
        property: "og:description",
        content: "Every after-call report in one place, with filters.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  pendingComponent: () => <PageLoading label="Loading reports…" />,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <main className="page" role="alert">
      <h1 className="text-xl font-semibold text-foreground">The reports couldn't be loaded</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
    </main>
  ),
  notFoundComponent: () => <main className="p-8 text-foreground">Page not found.</main>,
  component: Reports,
});

function Reports() {
  const { userId } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { t } = useLang();
  const { data: membership } = useSuspenseQuery(membershipQuery(userId));
  const manager = membership?.role === "manager";
  const filters = reportFilters(search);
  const reports = useQuery({ ...reportsQuery(filters), enabled: membership !== null });
  const members = useQuery({ ...orgMembersQuery(), enabled: membership !== null });
  const [text, setText] = useState("");
  if (!membership) return <NoWorkspace />;

  // One filter replaced; the default value is left out of the address.
  const set = (key: (typeof KEYS)[number], value: string) =>
    navigate({
      to: ".",
      search: (prev) => {
        const next: Search = { ...prev };
        delete next[key];
        if (value) next[key] = value;
        return next;
      },
      replace: true,
    });
  const nameOf = (id: string) =>
    members.data?.find((member) => member.user_id === id)?.display_name ?? "Team member";
  const shown = reports.data?.filter((report) => reportMatches(report, text)) ?? [];
  const filtered =
    filters.period !== "7" || filters.agent !== "" || filters.result !== "" || text !== "";

  return (
    <Page
      title="All reports"
      intro={
        manager
          ? "Every after-call report in your workspace."
          : "Every after-call report on the leads assigned to you."
      }
    >
      <div className="mt-5 grid gap-3 rounded-2xl border border-border bg-card p-3 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative sm:col-span-2 lg:col-span-4">
          <Label htmlFor="report-search" className="sr-only">
            Search reports
          </Label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id="report-search"
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Search by client, phone or note"
            className="h-11 pl-9"
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="report-period" className="text-xs text-muted-foreground">
            Period
          </Label>
          <select
            id="report-period"
            value={filters.period}
            onChange={(event) =>
              set("period", event.target.value === "7" ? "" : event.target.value)
            }
            className={`${selectClass} h-11`}
          >
            {REPORT_PERIODS.map((period) => (
              <option key={period} value={period}>
                {REPORT_PERIOD_LABELS[period]}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="report-result" className="text-xs text-muted-foreground">
            Result
          </Label>
          <select
            id="report-result"
            value={filters.result}
            onChange={(event) => set("result", event.target.value)}
            className={`${selectClass} h-11`}
          >
            <option value="">All results</option>
            {RESULTS.map((result) => (
              <option key={result} value={result}>
                {t(`result.${result}`)}
              </option>
            ))}
          </select>
        </div>
        {manager ? (
          <div className="grid gap-1">
            <Label htmlFor="report-agent" className="text-xs text-muted-foreground">
              Reported by
            </Label>
            <select
              id="report-agent"
              value={filters.agent}
              onChange={(event) => set("agent", event.target.value)}
              className={`${selectClass} h-11`}
            >
              <option value="">Everyone</option>
              {(members.data ?? []).map((member) => (
                <option key={member.user_id} value={member.user_id}>
                  {member.display_name}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        <div className="grid gap-1">
          <span className="text-xs text-muted-foreground">Order</span>
          <Button
            type="button"
            variant="outline"
            className="h-11 justify-start"
            onClick={() => set("sort", filters.oldestFirst ? "" : "oldest")}
          >
            <ArrowDownUp aria-hidden="true" />
            {filters.oldestFirst ? "Oldest first" : "Newest first"}
          </Button>
        </div>
      </div>

      {reports.isPending ? (
        <Loading label="Loading reports…" />
      ) : reports.isError ? (
        <LoadError what="The reports" onRetry={() => reports.refetch()} />
      ) : shown.length === 0 ? (
        <Empty
          title={filtered ? "No reports match" : "No reports in the last 7 days"}
          hint={
            filtered
              ? "Try a longer period or clear a filter."
              : "Reports appear here as soon as someone saves one after a call or meeting."
          }
        />
      ) : (
        <>
          <p role="status" className="mt-5 text-sm text-muted-foreground">
            {shown.length} {shown.length === 1 ? "report" : "reports"}
            {reports.data.length === REPORT_LIMIT
              ? ` · only the ${REPORT_LIMIT} ${filters.oldestFirst ? "oldest" : "newest"} are loaded; narrow the filters to see others`
              : ""}
          </p>
          <ol className="mt-3 grid gap-3">
            {shown.map((report) => {
              const result =
                report.result && isResult(report.result)
                  ? report.result
                  : report.outcome === "no_answer"
                    ? "no_answer"
                    : "connected";
              const reached = result === "connected" || result === "callback";
              return (
                <li key={report.id}>
                  <Link
                    to="/leads/$leadId"
                    params={{ leadId: report.lead_id }}
                    className="block rounded-2xl border border-border bg-card p-4 shadow-xs outline-hidden transition-colors hover:border-primary/60 hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {report.lead?.full_name ?? "Lead"}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {report.lead?.phone_e164 ?? ""}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2.5 py-1 text-xs font-medium",
                          reached
                            ? "bg-accent text-accent-foreground"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        {t(`result.${result}`)}
                      </span>
                    </div>
                    <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <span>
                        {isChannel(report.channel) ? t(`channel.${report.channel}`) : "Contact"}
                      </span>
                      {isReason(report.reason) ? (
                        <span>· {t(`reason.${report.reason}`)}</span>
                      ) : null}
                      {report.progressed ? (
                        <span className="inline-flex items-center gap-1 font-medium text-foreground">
                          <TrendingUp className="size-3.5 text-primary" aria-hidden="true" />
                          {t("report.moved")}
                        </span>
                      ) : null}
                    </p>
                    {report.summary ? (
                      <p className="mt-2 line-clamp-3 text-sm break-words whitespace-pre-wrap text-foreground">
                        {report.summary}
                      </p>
                    ) : null}
                    {report.next_action && report.next_due_at ? (
                      <p className="mt-2 inline-flex min-w-0 items-center gap-1 text-xs text-foreground">
                        <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 break-words">
                          Next: {nextActionLabel(report.next_action)} ·{" "}
                          {formatWhen(new Date(report.next_due_at))}
                        </span>
                      </p>
                    ) : null}
                    <p className="mt-2 border-t border-border pt-2 text-xs text-muted-foreground">
                      {nameOf(report.actor_id)} · {formatWhen(new Date(report.created_at))}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </Page>
  );
}
