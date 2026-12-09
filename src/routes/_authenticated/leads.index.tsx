import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { CsvImport } from "@/components/leads/csv-import";
import { LeadForm } from "@/components/leads/lead-form";
import {
  Empty,
  LeadRow,
  LoadError,
  Loading,
  NoWorkspace,
  Page,
  PageLoading,
  selectClass,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isStage, isUuid, STAGE_LABELS, STAGES } from "@/lib/leads";
import { createLead } from "@/lib/leads.functions";
import {
  leadsQuery,
  membershipQuery,
  orgMembersQuery,
  type LeadFilters,
} from "@/lib/leads.queries";

const LIMIT = 100;

type Filters = { q?: string; stage?: string; assignee?: string };

// The filters with one of them replaced; an empty value removes it from the address.
function withFilter(prev: Filters, key: keyof Filters, value: string): Filters {
  const next: Filters = { ...prev };
  delete next[key];
  if (value) next[key] = value;
  return next;
}

export const Route = createFileRoute("/_authenticated/leads/")({
  validateSearch: (search: Record<string, unknown>): Filters => {
    const text = (key: string) => {
      const value = search[key];
      return typeof value === "string" && value !== "" ? value : undefined;
    };
    const [q, stage, assignee] = [text("q"), text("stage"), text("assignee")];
    return { ...(q ? { q } : {}), ...(stage ? { stage } : {}), ...(assignee ? { assignee } : {}) };
  },
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(membershipQuery(context.userId));
  },
  head: () => ({
    meta: [
      { title: "Leads — WinFlux" },
      { name: "description", content: "Add, search and manage your leads." },
      { property: "og:title", content: "Leads — WinFlux" },
      { property: "og:description", content: "Add, search and manage your leads." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LeadHub,
  pendingComponent: () => <PageLoading label="Loading leads…" />,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <main className="page" role="alert">
      <h1 className="text-xl font-semibold text-foreground">Leads couldn't be loaded</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
    </main>
  ),
  notFoundComponent: () => <main className="p-8 text-foreground">Page not found.</main>,
});

function LeadHub() {
  const { userId } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: membership } = useSuspenseQuery(membershipQuery(userId));
  const manager = membership?.role === "manager";

  const stage = search.stage && isStage(search.stage) ? search.stage : "";
  const assignee =
    manager && search.assignee && (search.assignee === "unassigned" || isUuid(search.assignee))
      ? search.assignee
      : "";
  const filters: LeadFilters = { q: search.q ?? "", stage, assignee, limit: LIMIT };

  const leads = useQuery({ ...leadsQuery(filters), enabled: membership !== null });
  const members = useQuery({ ...orgMembersQuery(), enabled: manager });
  const [adding, setAdding] = useState(false);
  const add = useLeadAction(useServerFn(createLead), {
    success: "Lead added.",
    toastErrors: false,
  });

  // The search box updates the address after a short pause, so typing stays smooth.
  const [text, setText] = useState(search.q ?? "");
  useEffect(() => {
    const timer = setTimeout(() => {
      if (text !== (search.q ?? "")) {
        navigate({ to: ".", search: (prev) => withFilter(prev, "q", text), replace: true });
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [text, search.q, navigate]);

  if (!membership) return <NoWorkspace />;

  const nameOf = new Map(members.data?.map((member) => [member.user_id, member.display_name]));
  const filtered = filters.q !== "" || stage !== "" || assignee !== "";

  return (
    <Page
      title="Leads"
      intro={manager ? "Every lead in your workspace." : "The leads assigned to you."}
      action={
        <div className="flex flex-wrap gap-2">
          {manager && members.isSuccess ? <CsvImport members={members.data} /> : null}
          <Button
            onClick={() => {
              add.reset();
              setAdding(true);
            }}
          >
            <Plus />
            Add lead
          </Button>
        </div>
      }
    >
      <p className="mt-3 text-sm">
        <Link
          to="/pipeline"
          className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4"
        >
          View as pipeline →
        </Link>
      </p>
      <div className="mt-2 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <div className="relative min-w-0">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Search leads"
            placeholder="Search by name, phone or email"
            className="h-10 pl-9"
            maxLength={60}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="filter-stage" className="sr-only">
            Stage
          </Label>
          <select
            id="filter-stage"
            className={`${selectClass} sm:w-40`}
            value={stage}
            onChange={(event) =>
              navigate({
                to: ".",
                search: (prev) => withFilter(prev, "stage", event.target.value),
                replace: true,
              })
            }
          >
            <option value="">All stages</option>
            {STAGES.map((value) => (
              <option key={value} value={value}>
                {STAGE_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
        {manager ? (
          <div className="grid gap-1">
            <Label htmlFor="filter-assignee" className="sr-only">
              Assigned to
            </Label>
            <select
              id="filter-assignee"
              className={`${selectClass} sm:w-48`}
              value={assignee}
              onChange={(event) =>
                navigate({
                  to: ".",
                  search: (prev) => withFilter(prev, "assignee", event.target.value),
                  replace: true,
                })
              }
            >
              <option value="">Everyone</option>
              <option value="unassigned">Unassigned</option>
              {members.data?.map((member) => (
                <option key={member.user_id} value={member.user_id}>
                  {member.display_name}
                  {member.active ? "" : " (inactive)"}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      {leads.isPending ? (
        <Loading label="Loading leads…" />
      ) : leads.isError ? (
        <LoadError what="The leads" onRetry={() => leads.refetch()} />
      ) : leads.data.leads.length === 0 ? (
        <Empty
          title={filtered ? "No leads match" : "No leads yet"}
          hint={
            filtered
              ? "Try a different search or clear the filters."
              : "Add your first lead to get started."
          }
        />
      ) : (
        <>
          <p className="mt-4 text-xs text-muted-foreground" aria-live="polite">
            {leads.data.total > leads.data.leads.length
              ? `Showing the ${leads.data.leads.length} most recently updated of ${leads.data.total} leads. Search or filter to narrow down.`
              : `${leads.data.total} ${leads.data.total === 1 ? "lead" : "leads"}`}
          </p>
          <ul
            className={`mt-2 divide-y divide-border rounded-xl border border-border bg-card ${leads.isPlaceholderData ? "opacity-60" : ""}`}
          >
            {leads.data.leads.map((lead) => (
              <LeadRow
                key={lead.id}
                lead={lead}
                {...(manager
                  ? {
                      detail: lead.assigned_to
                        ? (nameOf.get(lead.assigned_to) ?? "Assigned")
                        : "Unassigned",
                    }
                  : {})}
              />
            ))}
          </ul>
        </>
      )}

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add a lead</DialogTitle>
            <DialogDescription>
              {manager ? "New leads start unassigned." : "Leads you add are assigned to you."}
            </DialogDescription>
          </DialogHeader>
          {adding ? (
            <LeadForm
              withFollowUp
              submitLabel="Save lead"
              saving={add.isPending}
              serverError={add.isError ? leadActionMessage(add.error) : null}
              onSubmit={(lead, nextFollowUpAt) =>
                add.mutate({ ...lead, nextFollowUpAt }, { onSuccess: () => setAdding(false) })
              }
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </Page>
  );
}
