import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { PhoneCall } from "lucide-react";
import { useEffect, useState } from "react";
import { LoginIdManager } from "@/components/login-id-manager";
import { TeamMembers } from "@/components/team-members";
import { LoadError, Loading, NoWorkspace, Page, PageLoading } from "@/components/leads/parts";
import { STAGE_LABELS, STAGES } from "@/lib/leads";
import { leadSummaryQuery, membershipQuery, orgMembersQuery } from "@/lib/leads.queries";
import { callState } from "@/lib/profile";
import { callSignalsQuery } from "@/lib/profile.queries";

export const Route = createFileRoute("/_authenticated/command-center")({
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(membershipQuery(context.userId));
  },
  head: () => ({
    meta: [
      { title: "Command Center — WinFlux" },
      {
        name: "description",
        content: "Management view: allocation, escalations and the state of every lead.",
      },
      { property: "og:title", content: "Command Center — WinFlux" },
      {
        property: "og:description",
        content: "Management view: allocation, escalations and the state of every lead.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CommandCenter,
  pendingComponent: () => <PageLoading label="Loading Command Center…" />,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <main className="page" role="alert">
      <h1 className="text-xl font-semibold text-foreground">
        The Command Center couldn't be loaded
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
    </main>
  ),
  notFoundComponent: () => <main className="p-8 text-foreground">Page not found.</main>,
});

function CommandCenter() {
  const { userId } = Route.useRouteContext();
  const { data: membership } = useSuspenseQuery(membershipQuery(userId));
  const summary = useQuery({ ...leadSummaryQuery(), enabled: membership !== null });
  const members = useQuery({ ...orgMembersQuery(), enabled: membership !== null });
  const signals = useQuery({ ...callSignalsQuery(), enabled: membership !== null });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 10_000);
    return () => window.clearInterval(timer);
  }, []);
  // Only people whose own device sent a fresh "on a call" signal; everyone else is not listed.
  const onCall = (members.data ?? []).filter(
    (member) =>
      member.active &&
      callState(signals.data?.[member.user_id] ?? null, new Date(now)) === "on_call",
  );
  if (!membership) return <NoWorkspace />;
  const manager = membership.role === "manager";
  const counts = summary.data;

  return (
    <Page
      title="Command Center"
      intro={`${membership.orgName} · ${manager ? "Counts cover every lead in your workspace." : "Counts cover the leads assigned to you."}`}
    >
      <section
        aria-labelledby="live-calls-title"
        className="mt-5 rounded-2xl border border-border bg-card p-4 shadow-xs"
      >
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <h2
            id="live-calls-title"
            className="flex items-center gap-2 text-sm font-semibold text-foreground"
          >
            <span
              className={`size-2.5 shrink-0 rounded-full ${onCall.length > 0 ? "animate-pulse bg-primary" : "bg-border"}`}
              aria-hidden="true"
            />
            On a call now
          </h2>
          <Link
            to="/roster"
            className="text-sm font-medium text-foreground underline underline-offset-4"
          >
            Team roster
          </Link>
        </div>
        {onCall.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Nobody is marked as on a call. People appear here when they tap Start call on their own
            phone.
          </p>
        ) : (
          <ul className="mt-3 flex flex-wrap gap-2">
            {onCall.map((member) => (
              <li
                key={member.user_id}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground"
              >
                <PhoneCall className="size-3.5 shrink-0" aria-hidden="true" />
                {member.display_name}
              </li>
            ))}
          </ul>
        )}
      </section>
      {summary.isPending ? (
        <Loading label="Loading counts…" />
      ) : summary.isError || !counts ? (
        <LoadError what="The counts" onRetry={() => summary.refetch()} />
      ) : (
        <>
          <ul className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Count
              label={manager ? "Open leads" : "My open leads"}
              value={manager ? counts.open : counts.mine}
              to="/leads"
            />
            {manager ? (
              <Count
                label="Unassigned"
                value={counts.unassigned}
                to="/leads"
                search={{ assignee: "unassigned" }}
              />
            ) : (
              <Count label="All my leads" value={counts.total} to="/leads" />
            )}
            <Count
              label="Overdue next actions"
              value={counts.overdue}
              to="/intelligence"
              urgent={counts.overdue > 0}
            />
            <Count label="Due in next 24 hours" value={counts.due_next_24h} to="/today" />
            <Count
              label="Escalated (24h+ late)"
              value={counts.escalated}
              to="/intelligence"
              urgent={counts.escalated > 0}
            />
            <Count
              label="Open, no next action"
              value={counts.no_next_action}
              to="/intelligence"
              urgent={counts.no_next_action > 0}
            />
          </ul>

          <h2 className="mt-8 text-sm font-medium text-muted-foreground">Leads by stage</h2>
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
            {STAGES.map((stage) => (
              <Count
                key={stage}
                label={STAGE_LABELS[stage]}
                value={counts[stage]}
                to="/leads"
                search={{ stage }}
                small
              />
            ))}
          </ul>
          <h2 className="mt-8 text-sm font-medium text-muted-foreground">Manage</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {(
              [
                {
                  to: "/reports",
                  label: "All reports",
                  hint: "Every after-call report, with filters",
                },
                { to: "/pipeline", label: "Sales pipeline", hint: "Leads by stage" },
                { to: "/roster", label: "Team roster", hint: "Members and last recorded work" },
                { to: "/team", label: "Call log team", hint: "Who can use the call log" },
                { to: "/files", label: "Your files", hint: "Uploaded documents" },
              ] as const
            ).map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  className="block rounded-2xl border border-border bg-card p-4 shadow-xs outline-hidden transition-colors hover:border-primary/60 hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="block text-sm font-medium text-foreground">{item.label}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{item.hint}</span>
                </Link>
              </li>
            ))}
          </ul>
          {manager ? (
            <>
              <TeamMembers userId={userId} />
              <LoginIdManager />
            </>
          ) : null}
          {counts.total === 0 ? (
            <p className="mt-6 text-sm text-muted-foreground">
              No leads yet. Add the first one in{" "}
              <Link to="/leads" className="underline underline-offset-4">
                Leads
              </Link>
              .
            </p>
          ) : null}
        </>
      )}
    </Page>
  );
}

function Count({
  label,
  value,
  to,
  search,
  urgent,
  small,
}: {
  label: string;
  value: number;
  to: "/leads" | "/today" | "/intelligence";
  search?: { stage?: string; assignee?: string };
  urgent?: boolean;
  small?: boolean;
}) {
  return (
    <li>
      <Link
        to={to}
        {...(search ? { search } : {})}
        className={`block rounded-2xl border bg-card p-4 shadow-xs outline-hidden transition-colors hover:border-primary/60 hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-ring/50 ${urgent && value > 0 ? "border-destructive/40" : "border-border"}`}
      >
        <span
          className={`block font-semibold tabular-nums ${small ? "text-2xl" : "text-3xl"} ${urgent ? "text-destructive" : "text-foreground"}`}
        >
          {value}
        </span>
        <span className="mt-1 block text-sm text-muted-foreground">{label}</span>
      </Link>
    </li>
  );
}
