import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import {
  FollowUp,
  LoadError,
  Loading,
  NoWorkspace,
  Page,
  PageLoading,
  selectClass,
} from "@/components/leads/parts";
import { useLeadAction } from "@/components/leads/use-lead-action";
import { isStage, STAGE_LABELS, STAGES, stageChangeProblem } from "@/lib/leads";
import { setLeadStage } from "@/lib/leads.functions";
import { leadsQuery, membershipQuery } from "@/lib/leads.queries";

const LIMIT = 300;

export const Route = createFileRoute("/_authenticated/pipeline")({
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(membershipQuery(context.userId));
  },
  head: () => ({
    meta: [
      { title: "Sales Pipeline — WinFlux" },
      { name: "description", content: "Your leads grouped by stage." },
      { property: "og:title", content: "Sales Pipeline — WinFlux" },
      { property: "og:description", content: "Your leads grouped by stage." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Pipeline,
  pendingComponent: () => <PageLoading label="Loading the pipeline…" />,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <main className="mx-auto max-w-2xl px-4 py-16" role="alert">
      <h1 className="text-xl font-semibold text-foreground">The pipeline couldn't be loaded</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
    </main>
  ),
  notFoundComponent: () => <main className="p-8 text-foreground">Page not found.</main>,
});

function Pipeline() {
  const { userId } = Route.useRouteContext();
  const { data: membership } = useSuspenseQuery(membershipQuery(userId));
  const leads = useQuery({
    ...leadsQuery({ q: "", stage: "", assignee: "", limit: LIMIT }),
    enabled: membership !== null,
  });
  const move = useLeadAction(useServerFn(setLeadStage), { success: "Stage updated." });
  if (!membership) return <NoWorkspace />;

  return (
    <Page
      title="Sales Pipeline"
      intro={
        membership.role === "manager"
          ? "Every lead in your workspace, by stage."
          : "Your leads, by stage."
      }
    >
      <p className="mt-3 text-sm">
        <Link
          to="/leads"
          className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4"
        >
          ← Leads list
        </Link>
      </p>
      {leads.isPending ? (
        <Loading label="Loading the pipeline…" />
      ) : leads.isError ? (
        <LoadError what="The pipeline" onRetry={() => leads.refetch()} />
      ) : (
        <>
          {leads.data.total > leads.data.leads.length ? (
            <p className="mt-4 text-xs text-muted-foreground">
              Showing the {leads.data.leads.length} most recently updated of {leads.data.total}{" "}
              leads.
            </p>
          ) : null}
          <div className="mt-6 grid gap-4 md:grid-flow-col md:auto-cols-[15rem] md:overflow-x-auto md:pb-4">
            {STAGES.map((stage) => {
              const rows = leads.data.leads.filter((lead) => lead.stage === stage);
              const id = `stage-${stage}`;
              return (
                <section
                  key={stage}
                  aria-labelledby={id}
                  className="min-w-0 rounded-xl border border-border bg-muted/40 p-3"
                >
                  <h2 id={id} className="px-1 text-sm font-medium text-foreground">
                    {STAGE_LABELS[stage]}{" "}
                    <span className="text-muted-foreground">({rows.length})</span>
                  </h2>
                  {rows.length === 0 ? (
                    <p className="px-1 py-3 text-xs text-muted-foreground">
                      No leads in this stage.
                    </p>
                  ) : (
                    <ul className="mt-2 grid gap-2">
                      {rows.map((lead) => {
                        const locked =
                          stageChangeProblem(
                            membership.role,
                            stage,
                            stage === "new" ? "contacted" : "new",
                          ) !== null;
                        return (
                          <li
                            key={lead.id}
                            className="min-w-0 rounded-lg border border-border bg-card p-3"
                          >
                            <Link
                              to="/leads/$leadId"
                              params={{ leadId: lead.id }}
                              className="block truncate text-sm font-medium text-foreground underline-offset-4 hover:underline"
                            >
                              {lead.full_name}
                            </Link>
                            <p className="truncate text-xs text-muted-foreground">
                              {lead.phone_e164}
                            </p>
                            <p className="mt-1">
                              <FollowUp at={lead.next_follow_up_at} action={lead.next_action} />
                            </p>
                            <label className="mt-2 block">
                              <span className="sr-only">Move {lead.full_name} to stage</span>
                              <select
                                className={`${selectClass} h-9`}
                                value={stage}
                                disabled={locked || move.isPending}
                                onChange={(event) => {
                                  if (isStage(event.target.value))
                                    move.mutate({ leadId: lead.id, stage: event.target.value });
                                }}
                              >
                                {STAGES.map((option) => (
                                  <option key={option} value={option}>
                                    {option === stage
                                      ? STAGE_LABELS[option]
                                      : `Move to ${STAGE_LABELS[option]}`}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}
    </Page>
  );
}
