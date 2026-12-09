import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { ChevronRight, ClipboardList } from "lucide-react";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import {
  Empty,
  LeadRow,
  LoadError,
  Loading,
  NoWorkspace,
  Page,
  PageLoading,
} from "@/components/leads/parts";
import { isClosed, isStage } from "@/lib/leads";
import {
  leadsQuery,
  membershipQuery,
  orgMembersQuery,
  recentActivitiesQuery,
} from "@/lib/leads.queries";
import { executionStats, nextActionStatus } from "@/lib/next-action";
import { OperatingPlanPanel, type PlanState } from "@/components/leads/operating-plan-panel";
import { buildOperationalPlan, STALLED_DAYS } from "@/lib/operating-plan";

export const Route = createFileRoute("/_authenticated/intelligence")({
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(membershipQuery(context.userId));
  },
  head: () => ({
    meta: [
      { title: "Intelligence — WinFlux" },
      { name: "description", content: "Real sales progress, leads at risk and coaching points." },
      { property: "og:title", content: "Intelligence — WinFlux" },
      {
        property: "og:description",
        content: "Real sales progress, leads at risk and coaching points.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Intelligence,
  pendingComponent: () => <PageLoading label="Loading Intelligence…" />,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <main className="page" role="alert">
      <h1 className="text-xl font-semibold text-foreground">Intelligence couldn't be loaded</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
    </main>
  ),
  notFoundComponent: () => <main className="p-8 text-foreground">Page not found.</main>,
});

function Intelligence() {
  const { userId } = Route.useRouteContext();
  const { data: membership } = useSuspenseQuery(membershipQuery(userId));
  const enabled = membership !== null;
  const leads = useQuery({
    ...leadsQuery({ q: "", stage: "", assignee: "", limit: 300 }),
    enabled,
  });
  const activities = useQuery({ ...recentActivitiesQuery(), enabled });
  const members = useQuery({ ...orgMembersQuery(), enabled });
  if (!membership) return <NoWorkspace />;
  const manager = membership.role === "manager";
  const memberName = (id: string) =>
    members.data?.find((member) => member.user_id === id)?.display_name ??
    (id === userId ? membership.displayName : null);
  const planPanel = (state: PlanState) => (
    <OperatingPlanPanel state={state} manager={manager} userId={userId} nameOf={memberName} />
  );

  if (leads.isPending || activities.isPending) {
    return (
      <Page title="Intelligence">
        {planPanel({ status: "loading" })}
        <Loading label="Reading your sales data…" />
      </Page>
    );
  }
  if (leads.isError || activities.isError) {
    return (
      <Page title="Intelligence">
        {planPanel({
          status: "error",
          onRetry: () => {
            leads.refetch();
            activities.refetch();
          },
        })}
        <LoadError
          what="The insights"
          onRetry={() => {
            leads.refetch();
            activities.refetch();
          }}
        />
      </Page>
    );
  }

  const now = new Date();
  const open = leads.data.leads.filter((lead) => !(isStage(lead.stage) && isClosed(lead.stage)));
  const statusOf = (lead: { next_follow_up_at: string | null }) =>
    nextActionStatus(lead.next_follow_up_at, now);
  const escalated = open.filter((lead) => statusOf(lead) === "escalated");
  const noAction = open.filter((lead) => statusOf(lead) === "none");
  const stalledBefore = now.getTime() - STALLED_DAYS * 24 * 3_600_000;
  const stalled = open.filter(
    (lead) =>
      new Date(lead.last_activity_at ?? lead.created_at).getTime() < stalledBefore &&
      statusOf(lead) !== "escalated" &&
      statusOf(lead) !== "none",
  );
  const stats = executionStats(activities.data);
  const nameOf = (id: string | null) =>
    members.data?.find((member) => member.user_id === id)?.display_name ?? "Unassigned";

  // Owners are checked against the member list only when a manager's list has loaded.
  const plan = buildOperationalPlan({
    leads: leads.data.leads,
    total: leads.data.total,
    userId,
    role: manager ? "manager" : "agent",
    now,
    ...(manager && members.data
      ? {
          activeOwnerIds: members.data
            .filter((member) => member.active)
            .map((member) => member.user_id),
        }
      : {}),
  });

  const coaching: string[] = [];
  if (stats.contacts === 0 && open.length > 0)
    coaching.push(
      "No contact was logged in the last 7 days. Log every call or meeting so progress can be measured.",
    );
  if (stats.contacts >= 5 && stats.reached * 2 < stats.contacts)
    coaching.push(
      "More than half of the contact attempts got no answer. Try another time of day or a message first.",
    );
  if (stats.reached >= 5 && stats.progressed * 4 < stats.reached)
    coaching.push(
      "Clients are being reached, but few conversations move the sale forward. End each call by agreeing a concrete step, such as a site visit.",
    );
  if (noAction.length > 0)
    coaching.push(
      `${noAction.length} open ${noAction.length === 1 ? "lead has" : "leads have"} no next action. Each one is a client who may be forgotten.`,
    );
  if (escalated.length > 0)
    coaching.push(
      `${escalated.length} next ${escalated.length === 1 ? "action is" : "actions are"} more than 24 hours late and ${manager ? "need your attention" : "visible to your manager"}.`,
    );

  const people = manager
    ? (members.data ?? [])
        .filter((member) => member.active)
        .map((member) => {
          const mine = open.filter((lead) => lead.assigned_to === member.user_id);
          const done = executionStats(
            activities.data.filter((activity) => activity.actor_id === member.user_id),
          );
          return {
            id: member.user_id,
            name: member.display_name,
            open: mine.length,
            escalated: mine.filter((lead) => statusOf(lead) === "escalated").length,
            noAction: mine.filter((lead) => statusOf(lead) === "none").length,
            contacts: done.contacts,
            progressed: done.progressed,
          };
        })
    : [];

  return (
    <Page
      title="Intelligence"
      intro={
        manager
          ? "Real progress across your workspace, not just the number of calls."
          : "Your real progress, not just the number of calls."
      }
    >
      {planPanel({ status: "ready", plan })}
      <Link
        to="/reports"
        className="mt-5 grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-xs outline-hidden transition-colors hover:border-primary/60 hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="flex size-9 items-center justify-center rounded-xl bg-accent text-accent-foreground">
          <ClipboardList className="size-4" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-medium text-foreground">All reports</span>
          <span className="block text-xs text-muted-foreground">
            Every after-call report in one place, with filters.
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
      <h2 className="mt-6 text-sm font-medium text-muted-foreground">Last 7 days</h2>
      <ul className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Contacts logged" value={String(stats.contacts)} />
        <Stat label="Clients reached" value={String(stats.reached)} />
        <Stat label="Sales moved forward" value={String(stats.progressed)} />
        <Stat label="Progress rate" value={`${stats.progressRate}%`} />
      </ul>

      <h2 className="mt-8 text-sm font-medium text-muted-foreground">Coaching points</h2>
      {coaching.length === 0 ? (
        <p className="mt-3 rounded-xl border border-border bg-card p-4 text-sm text-foreground">
          {open.length === 0
            ? "Add leads and log your contacts to see coaching points here."
            : "Every open lead has a next action on time. Keep it up."}
        </p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {coaching.map((point) => (
            <li
              key={point}
              className="rounded-xl border border-border bg-card p-4 text-sm text-foreground"
            >
              {point}
            </li>
          ))}
        </ul>
      )}

      {manager && people.length > 0 ? (
        <>
          <h2 className="mt-8 text-sm font-medium text-muted-foreground">By team member</h2>
          <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="p-3 font-medium">
                    Name
                  </th>
                  <th scope="col" className="p-3 font-medium">
                    Open leads
                  </th>
                  <th scope="col" className="p-3 font-medium">
                    Escalated
                  </th>
                  <th scope="col" className="p-3 font-medium">
                    No next action
                  </th>
                  <th scope="col" className="p-3 font-medium">
                    Contacts (7d)
                  </th>
                  <th scope="col" className="p-3 font-medium">
                    Moved forward
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {people.map((person) => (
                  <tr key={person.id}>
                    <th scope="row" className="p-3 font-medium text-foreground">
                      {person.name}
                    </th>
                    <td className="p-3 tabular-nums text-foreground">{person.open}</td>
                    <td
                      className={`p-3 tabular-nums ${person.escalated > 0 ? "font-semibold text-destructive" : "text-foreground"}`}
                    >
                      {person.escalated}
                    </td>
                    <td
                      className={`p-3 tabular-nums ${person.noAction > 0 ? "font-semibold text-destructive" : "text-foreground"}`}
                    >
                      {person.noAction}
                    </td>
                    <td className="p-3 tabular-nums text-foreground">{person.contacts}</td>
                    <td className="p-3 tabular-nums text-foreground">{person.progressed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}

      <h2 className="mt-8 text-sm font-medium text-muted-foreground">Leads at risk</h2>
      {escalated.length + noAction.length + stalled.length === 0 ? (
        <Empty
          title="No lead is at risk"
          hint="Leads show here when a next action is very late, missing, or nothing has happened for a week."
        />
      ) : (
        [
          { title: "Escalated — next action more than 24 hours late", rows: escalated },
          { title: "No next action", rows: noAction },
          { title: `No contact for ${STALLED_DAYS} days`, rows: stalled },
        ].map((group) =>
          group.rows.length === 0 ? null : (
            <section key={group.title} className="mt-4" aria-label={group.title}>
              <h3 className="text-sm font-medium text-destructive">
                {group.title} ({group.rows.length})
              </h3>
              <ul className="mt-2 divide-y divide-border rounded-xl border border-border bg-card">
                {group.rows.slice(0, 20).map((lead) => (
                  <LeadRow
                    key={lead.id}
                    lead={lead}
                    {...(manager ? { detail: nameOf(lead.assigned_to) } : {})}
                  />
                ))}
              </ul>
            </section>
          ),
        )
      )}
    </Page>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <li className="rounded-xl border border-border bg-card p-4">
      <span className="block text-3xl font-semibold tabular-nums text-foreground">{value}</span>
      <span className="mt-1 block text-sm text-muted-foreground">{label}</span>
    </li>
  );
}
