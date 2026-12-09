import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ClipboardCheck, Pencil } from "lucide-react";
import { LeadForm } from "@/components/leads/lead-form";
import { CallBriefButton } from "@/components/leads/call-brief";
import { LogActivityForm } from "@/components/leads/log-activity";
import {
  FollowUp,
  LoadError,
  Loading,
  NoWorkspace,
  Page,
  PageLoading,
  selectClass,
  StageBadge,
} from "@/components/leads/parts";
import { leadActionMessage, useLeadAction } from "@/components/leads/use-lead-action";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  describeEvent,
  formatWhen,
  isClosed,
  isStage,
  STAGE_LABELS,
  STAGES,
  stageChangeProblem,
} from "@/lib/leads";
import { assignLead, setLeadStage, updateLead } from "@/lib/leads.functions";
import {
  leadActivitiesQuery,
  leadEventsQuery,
  leadQuery,
  membershipQuery,
  orgMembersQuery,
} from "@/lib/leads.queries";
import { CHANNEL_LABELS, isChannel } from "@/lib/next-action";

export const Route = createFileRoute("/_authenticated/leads/$leadId")({
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(membershipQuery(context.userId));
  },
  head: () => ({
    meta: [
      { title: "Lead — WinFlux" },
      { name: "description", content: "A lead's details, stage, follow-up and history." },
      { property: "og:title", content: "Lead — WinFlux" },
      { property: "og:description", content: "A lead's details, stage, follow-up and history." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LeadDetail,
  pendingComponent: () => <PageLoading label="Loading lead…" />,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <main className="mx-auto max-w-2xl px-4 py-16" role="alert">
      <h1 className="text-xl font-semibold text-foreground">This lead couldn't be loaded</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
    </main>
  ),
  notFoundComponent: () => <main className="p-8 text-foreground">Page not found.</main>,
});

function LeadDetail() {
  const { userId } = Route.useRouteContext();
  const { leadId } = Route.useParams();
  const { data: membership } = useSuspenseQuery(membershipQuery(userId));
  const enabled = membership !== null;
  const lead = useQuery({ ...leadQuery(leadId), enabled });
  const events = useQuery({ ...leadEventsQuery(leadId), enabled });
  const activities = useQuery({ ...leadActivitiesQuery(leadId), enabled });
  const members = useQuery({ ...orgMembersQuery(), enabled });

  if (!membership) return <NoWorkspace />;

  const back = (
    <Link to="/leads" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
      ← Leads
    </Link>
  );
  if (lead.isPending) {
    return (
      <Page title="Lead">
        <Loading label="Loading lead…" />
      </Page>
    );
  }
  if (lead.isError) {
    return (
      <Page title="Lead">
        <LoadError what="This lead" onRetry={() => lead.refetch()} />
      </Page>
    );
  }
  if (!lead.data) {
    return (
      <Page title="Lead not available">
        <p className="mt-4 text-sm text-muted-foreground">
          This lead doesn't exist or isn't assigned to you.
        </p>
        <p className="mt-4">{back}</p>
      </Page>
    );
  }

  const nameOf = (id: string | null) =>
    members.data?.find((member) => member.user_id === id)?.display_name ?? "a team member";

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 md:py-10">
      {back}
      <Details lead={lead.data} />
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <NextActionCard
          lead={lead.data}
          role={membership.role}
          ownerName={
            lead.data.assigned_to ? nameOf(lead.data.assigned_to) : "nobody yet (unassigned)"
          }
        />
        <StageCard lead={lead.data} role={membership.role} />
        <AssignCard
          lead={lead.data}
          manager={membership.role === "manager"}
          members={members.data ?? []}
          nameOf={nameOf}
        />
      </div>

      <section aria-labelledby="activity-heading" className="mt-8">
        <h2 id="activity-heading" className="text-sm font-medium text-muted-foreground">
          Contacts with the client
        </h2>
        {activities.isPending ? (
          <Loading label="Loading contacts…" />
        ) : activities.isError ? (
          <LoadError what="The contacts" onRetry={() => activities.refetch()} />
        ) : activities.data.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            No contact logged yet. Use "Log activity" after you call or meet the client.
          </p>
        ) : (
          <ol className="mt-3 divide-y divide-border rounded-xl border border-border bg-card">
            {activities.data.map((activity) => (
              <li key={activity.id} className="p-4">
                <p className="text-sm font-medium text-foreground">
                  {isChannel(activity.channel) ? CHANNEL_LABELS[activity.channel] : "Contact"} ·{" "}
                  {activity.outcome === "no_answer"
                    ? "No answer"
                    : activity.progressed
                      ? "Sale moved forward"
                      : "Spoke, no progress"}
                </p>
                {activity.summary ? (
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-foreground">
                    {activity.summary}
                  </p>
                ) : null}
                <p className="mt-1 text-xs text-muted-foreground">
                  {nameOf(activity.actor_id)} · {formatWhen(new Date(activity.created_at))}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="history-heading" className="mt-8">
        <h2 id="history-heading" className="text-sm font-medium text-muted-foreground">
          History
        </h2>
        {events.isPending ? (
          <Loading label="Loading history…" />
        ) : events.isError ? (
          <LoadError what="The history" onRetry={() => events.refetch()} />
        ) : (
          <ol className="mt-3 divide-y divide-border rounded-xl border border-border bg-card">
            {events.data.map((event) => (
              <li key={event.id} className="p-4">
                <p className="text-sm text-foreground">{describeEvent(event, nameOf)}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {nameOf(event.actor_id)} · {formatWhen(new Date(event.created_at))}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </main>
  );
}

type Lead = {
  id: string;
  full_name: string;
  phone_e164: string;
  email: string;
  source: string;
  notes: string;
  stage: string;
  assigned_to: string | null;
  next_follow_up_at: string | null;
  next_action: string;
};
type Role = "manager" | "agent";
const card = "rounded-xl border border-border bg-card p-4";

function Details({ lead }: { lead: Lead }) {
  const [editing, setEditing] = useState(false);
  const save = useLeadAction(useServerFn(updateLead), {
    success: "Lead updated.",
    toastErrors: false,
  });
  return (
    <>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-semibold tracking-tight text-foreground md:text-3xl">
            {lead.full_name}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
            <a
              href={`tel:${lead.phone_e164}`}
              className="font-medium text-foreground underline underline-offset-4"
            >
              {lead.phone_e164}
            </a>
            <StageBadge stage={lead.stage} />
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            save.reset();
            setEditing(true);
          }}
        >
          <Pencil />
          Edit
        </Button>
      </div>
      <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="text-muted-foreground">Email</dt>
          <dd className="break-words text-foreground">{lead.email || "—"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-muted-foreground">Source</dt>
          <dd className="break-words text-foreground">{lead.source || "—"}</dd>
        </div>
        <div className="min-w-0 sm:col-span-2">
          <dt className="text-muted-foreground">Notes</dt>
          <dd className="whitespace-pre-wrap break-words text-foreground">{lead.notes || "—"}</dd>
        </div>
      </dl>

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit lead</DialogTitle>
            <DialogDescription>Changes are recorded in the lead's history.</DialogDescription>
          </DialogHeader>
          {editing ? (
            <LeadForm
              initial={{
                fullName: lead.full_name,
                phone: lead.phone_e164,
                email: lead.email,
                source: lead.source,
                notes: lead.notes,
              }}
              submitLabel="Save changes"
              saving={save.isPending}
              serverError={save.isError ? leadActionMessage(save.error) : null}
              onSubmit={(values) =>
                save.mutate({ ...values, leadId: lead.id }, { onSuccess: () => setEditing(false) })
              }
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function StageCard({ lead, role }: { lead: Lead; role: Role }) {
  const change = useLeadAction(useServerFn(setLeadStage), { success: "Stage updated." });
  const current = isStage(lead.stage) ? lead.stage : "new";
  const locked = stageChangeProblem(role, current, current === "new" ? "contacted" : "new");
  return (
    <section className={card}>
      <Label htmlFor="lead-stage">Stage</Label>
      <select
        id="lead-stage"
        className={`${selectClass} mt-2`}
        value={current}
        disabled={change.isPending || locked !== null}
        aria-describedby="lead-stage-hint"
        onChange={(event) => change.mutate({ leadId: lead.id, stage: event.target.value })}
      >
        {STAGES.map((stage) => (
          <option key={stage} value={stage}>
            {STAGE_LABELS[stage]}
          </option>
        ))}
      </select>
      <p id="lead-stage-hint" className="mt-2 text-xs text-muted-foreground">
        {locked ?? "Marking a lead won or lost clears its next action."}
      </p>
    </section>
  );
}

function NextActionCard({ lead, role, ownerName }: { lead: Lead; role: Role; ownerName: string }) {
  const [logging, setLogging] = useState(false);
  const closed = isStage(lead.stage) && isClosed(lead.stage);
  return (
    <section className={`${card} md:col-span-2`}>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="min-w-0">
          <h2 className="text-sm font-medium text-foreground">Next action</h2>
          <p className="mt-1">
            {closed ? (
              <span className="text-xs text-muted-foreground">
                Won and lost leads have no next action.
              </span>
            ) : (
              <FollowUp at={lead.next_follow_up_at} action={lead.next_action} />
            )}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Responsible: {ownerName}</p>
        </div>
        <div className="grid gap-2 sm:grid-flow-col">
          {closed ? null : <CallBriefButton leadId={lead.id} className="h-12 sm:h-10" />}
          {closed && role !== "manager" ? null : (
            <Button className="h-12 text-base sm:h-10 sm:text-sm" onClick={() => setLogging(true)}>
              <ClipboardCheck />
              Log activity
            </Button>
          )}
        </div>
      </div>
      <Dialog open={logging} onOpenChange={setLogging}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Log activity</DialogTitle>
            <DialogDescription>
              Record the contact and set what happens next, by when.
            </DialogDescription>
          </DialogHeader>
          {logging ? (
            <LogActivityForm
              lead={lead}
              role={role}
              ownerName={ownerName}
              onDone={() => setLogging(false)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function AssignCard({
  lead,
  manager,
  members,
  nameOf,
}: {
  lead: Lead;
  manager: boolean;
  members: { user_id: string; display_name: string; active: boolean }[];
  nameOf: (id: string | null) => string;
}) {
  const assign = useLeadAction(useServerFn(assignLead), { success: "Assignment updated." });
  if (!manager) {
    return (
      <section className={card}>
        <p className="text-sm font-medium text-foreground">Assigned to</p>
        <p className="mt-2 text-sm text-muted-foreground">
          You. Only a manager can reassign a lead.
        </p>
      </section>
    );
  }
  const current = members.find((member) => member.user_id === lead.assigned_to);
  return (
    <section className={`${card} md:col-span-2`}>
      <Label htmlFor="lead-assignee">Assigned to</Label>
      <select
        id="lead-assignee"
        className={`${selectClass} mt-2`}
        value={lead.assigned_to ?? ""}
        disabled={assign.isPending}
        onChange={(event) =>
          assign.mutate({ leadId: lead.id, assigneeId: event.target.value || null })
        }
      >
        <option value="">Unassigned</option>
        {current && !current.active ? (
          <option value={current.user_id} disabled>
            {nameOf(current.user_id)} (inactive)
          </option>
        ) : null}
        {members
          .filter((member) => member.active)
          .map((member) => (
            <option key={member.user_id} value={member.user_id}>
              {member.display_name}
            </option>
          ))}
      </select>
      <p className="mt-2 text-xs text-muted-foreground">
        Only active members of your workspace can be chosen.
      </p>
    </section>
  );
}
