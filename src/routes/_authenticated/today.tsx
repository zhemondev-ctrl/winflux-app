import { createFileRoute, type ErrorComponentProps } from "@tanstack/react-router";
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
import { nextActionStatus, type ActionStatus } from "@/lib/next-action";
import { membershipQuery, myLeadsQuery } from "@/lib/leads.queries";

export const Route = createFileRoute("/_authenticated/today")({
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(membershipQuery(context.userId));
  },
  head: () => ({
    meta: [
      { title: "Today — WinFlux" },
      { name: "description", content: "Everything you need to do today, lead by lead." },
      { property: "og:title", content: "Today — WinFlux" },
      {
        property: "og:description",
        content: "Everything you need to do today, lead by lead.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Today,
  pendingComponent: () => <PageLoading label="Loading today…" />,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <main className="mx-auto max-w-2xl px-4 py-16" role="alert">
      <h1 className="text-xl font-semibold text-foreground">Today couldn't be loaded</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
    </main>
  ),
  notFoundComponent: () => <main className="p-8 text-foreground">Page not found.</main>,
});

const GROUPS: { status: ActionStatus; title: string; urgent?: boolean }[] = [
  { status: "escalated", title: "Escalated — more than 24 hours late", urgent: true },
  { status: "overdue", title: "Overdue", urgent: true },
  { status: "today", title: "Due today" },
  { status: "none", title: "No next action — set one now", urgent: true },
  { status: "upcoming", title: "Coming up" },
];

function Today() {
  const { userId } = Route.useRouteContext();
  const { data: membership } = useSuspenseQuery(membershipQuery(userId));
  const leads = useQuery({ ...myLeadsQuery(userId), enabled: membership !== null });
  if (!membership) return <NoWorkspace />;
  const now = new Date();

  return (
    <Page
      title="Today"
      intro={`${membership.displayName} · every open lead of yours, most urgent first`}
    >
      {leads.isPending ? (
        <Loading label="Loading your leads…" />
      ) : leads.isError ? (
        <LoadError what="Your leads" onRetry={() => leads.refetch()} />
      ) : leads.data.length === 0 ? (
        <Empty
          title="Nothing assigned to you"
          hint={
            membership.role === "manager"
              ? "Assign a lead to yourself from Leads to see it here."
              : "Leads appear here when a manager assigns them to you, or when you add one."
          }
        />
      ) : (
        GROUPS.map((group) => {
          const rows = leads.data.filter(
            (lead) => nextActionStatus(lead.next_follow_up_at, now) === group.status,
          );
          if (rows.length === 0) return null;
          const id = `group-${group.status}`;
          return (
            <section key={group.status} aria-labelledby={id} className="mt-6">
              <h2
                id={id}
                className={`text-sm font-medium ${group.urgent ? "text-destructive" : "text-muted-foreground"}`}
              >
                {group.title} ({rows.length})
              </h2>
              <ul className="mt-2 divide-y divide-border rounded-xl border border-border bg-card">
                {rows.map((lead) => (
                  <LeadRow key={lead.id} lead={lead} />
                ))}
              </ul>
            </section>
          );
        })
      )}
    </Page>
  );
}
