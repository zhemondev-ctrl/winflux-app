import { createFileRoute, type ErrorComponentProps } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Phone } from "lucide-react";
import { useLang } from "@/components/lang";
import { CallBriefButton } from "@/components/leads/call-brief";
import { ReportButton } from "@/components/leads/call-report";
import { NoWorkspace, PageLoading } from "@/components/leads/parts";
import { MemberAvatar } from "@/components/member-avatar";
import { Button } from "@/components/ui/button";
import { VoicePanel } from "@/components/voice/voice-panel";
import {
  actionLabel,
  formatNumber,
  formatWhenIn,
  localeOf,
  stageLabel,
  type MessageKey,
} from "@/lib/i18n";
import { myAvatarQuery } from "@/lib/profile.queries";
import { nextActionStatus, type ActionStatus } from "@/lib/next-action";
import { cn } from "@/lib/utils";
import { nextBestLead, pendingCount } from "@/lib/lead-brief";
import { membershipQuery, myContactsTodayQuery, myLeadsQuery } from "@/lib/leads.queries";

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

const GROUPS: { status: ActionStatus; title: MessageKey; chip: MessageKey; urgent: boolean }[] = [
  { status: "escalated", title: "today.group.escalated", chip: "status.escalated", urgent: true },
  { status: "overdue", title: "today.group.overdue", chip: "status.overdue", urgent: true },
  { status: "today", title: "today.group.today", chip: "status.today", urgent: false },
  { status: "none", title: "today.group.none", chip: "status.none", urgent: true },
  { status: "upcoming", title: "today.group.upcoming", chip: "status.upcoming", urgent: false },
];

function Today() {
  const { userId } = Route.useRouteContext();
  const { lang, t } = useLang();
  const { data: membership } = useSuspenseQuery(membershipQuery(userId));
  const leads = useQuery({ ...myLeadsQuery(userId), enabled: membership !== null });
  const photo = useQuery({ ...myAvatarQuery(userId), enabled: membership !== null });
  const doneToday = useQuery({ ...myContactsTodayQuery(userId), enabled: membership !== null });
  if (!membership) return <NoWorkspace />;
  const now = new Date();
  const best = nextBestLead(leads.data ?? [], now);
  const bestStatus = best ? nextActionStatus(best.next_follow_up_at, now) : "none";
  const hour = now.getHours();
  const greeting: MessageKey =
    hour < 12 ? "home.morning" : hour < 17 ? "home.afternoon" : "home.evening";
  const grouped = GROUPS.map((group) => ({
    ...group,
    rows: (leads.data ?? []).filter(
      (lead) => nextActionStatus(lead.next_follow_up_at, now) === group.status,
    ),
  }));

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-5 md:py-10">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">
            {now.toLocaleDateString(localeOf(lang), {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight break-words text-foreground md:text-3xl">
            {t(greeting, { name: membership.displayName.split(" ").slice(-1)[0] ?? "" })}
          </h1>
        </div>
        <Link
          to="/profile"
          aria-label={t("nav.profile")}
          className="shrink-0 rounded-full outline-hidden focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <MemberAvatar
            name={membership.displayName}
            url={photo.data ?? null}
            className="size-12"
          />
        </Link>
      </div>
      {leads.data ? (
        <>
          <dl className="mt-4 grid grid-cols-3 gap-2">
            {(
              [
                ["home.assigned", leads.data.length],
                ["home.done", doneToday.data ?? 0],
                ["home.pending", pendingCount(leads.data, now)],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="rounded-xl border border-border bg-card px-3 py-2.5">
                <dd className="text-2xl font-semibold text-foreground tabular-nums">
                  {formatNumber(lang, value)}
                </dd>
                <dt className="text-xs leading-snug text-muted-foreground">{t(label)}</dt>
              </div>
            ))}
          </dl>
          {best ? (
            <section
              aria-labelledby="next-best-title"
              className="mt-3 rounded-2xl border border-primary/40 bg-card p-4"
            >
              <h2 id="next-best-title" className="text-xs font-semibold text-muted-foreground">
                {t("home.nextBest")}
              </h2>
              <p className="mt-1 truncate text-lg font-semibold text-foreground">
                {best.full_name}
              </p>
              <p
                className={cn(
                  "text-sm leading-relaxed break-words",
                  bestStatus === "upcoming" || bestStatus === "today"
                    ? "text-foreground"
                    : "font-medium text-destructive",
                )}
              >
                {best.next_follow_up_at
                  ? t("home.lateBy", {
                      status: t(`status.${bestStatus}`),
                      action: actionLabel(lang, best.next_action),
                      when: formatWhenIn(lang, new Date(best.next_follow_up_at)),
                    })
                  : t("home.setPlan")}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Button asChild className="h-11">
                  <a href={`tel:${best.phone_e164}`}>
                    <Phone aria-hidden="true" />
                    {t("home.callNow")}
                  </a>
                </Button>
                <ReportButton
                  lead={best}
                  leadName={best.full_name}
                  role={membership.role}
                  ownerName={membership.displayName}
                  className="h-11"
                />
                <CallBriefButton leadId={best.id} className="h-11" />
                <Button asChild variant="outline" className="h-11">
                  <Link to="/leads/$leadId" params={{ leadId: best.id }}>
                    {t("home.history")}
                  </Link>
                </Button>
              </div>
            </section>
          ) : null}
        </>
      ) : null}

      <VoicePanel isManager={membership.role === "manager"} myLeads={leads.data ?? null} />

      {leads.isPending ? (
        <p role="status" aria-live="polite" className="mt-6 text-sm text-muted-foreground">
          {t("today.loading")}
        </p>
      ) : leads.isError ? (
        <div role="alert" className="mt-6 rounded-xl border border-destructive/40 p-6">
          <p className="font-medium text-foreground">{t("today.loadError")}</p>
          <Button variant="outline" className="mt-4 h-11" onClick={() => leads.refetch()}>
            {t("today.retry")}
          </Button>
        </div>
      ) : (
        <>
          {leads.data.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-border p-8 text-center">
              <p className="font-medium text-foreground">{t("today.emptyTitle")}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {t(membership.role === "manager" ? "today.emptyManager" : "today.emptyAgent")}
              </p>
            </div>
          ) : (
            grouped.map((group) =>
              group.rows.length === 0 ? null : (
                <section
                  key={group.status}
                  id={`group-${group.status}`}
                  aria-labelledby={`group-title-${group.status}`}
                  className="mt-6 scroll-mt-16"
                >
                  <h2
                    id={`group-title-${group.status}`}
                    className={cn(
                      "text-sm font-semibold",
                      group.urgent ? "text-destructive" : "text-muted-foreground",
                    )}
                  >
                    {t(group.title)} ({formatNumber(lang, group.rows.length)})
                  </h2>
                  <ul className="mt-2 grid gap-2">
                    {group.rows.map((lead) => (
                      <li
                        key={lead.id}
                        className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-stretch overflow-hidden rounded-xl border border-border bg-card"
                      >
                        <Link
                          to="/leads/$leadId"
                          params={{ leadId: lead.id }}
                          aria-label={t("today.open", { name: lead.full_name })}
                          className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-4 outline-hidden hover:bg-accent/50 focus-visible:bg-accent/50"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-base font-semibold text-foreground">
                              {lead.full_name}
                            </span>
                            <span
                              className={cn(
                                "mt-0.5 block text-sm leading-relaxed break-words",
                                group.urgent ? "font-medium text-destructive" : "text-foreground",
                              )}
                            >
                              {lead.next_follow_up_at
                                ? `${actionLabel(lang, lead.next_action)} · ${formatWhenIn(lang, new Date(lead.next_follow_up_at))}`
                                : t("status.none")}
                            </span>
                            <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                              {stageLabel(lang, lead.stage)} · {lead.phone_e164}
                            </span>
                          </span>
                          <ChevronRight
                            className="size-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                        </Link>
                        <a
                          href={`tel:${lead.phone_e164}`}
                          aria-label={t("today.call", { name: lead.full_name })}
                          className="flex w-14 items-center justify-center border-l border-border text-foreground outline-hidden hover:bg-accent focus-visible:bg-accent"
                        >
                          <Phone className="size-5 shrink-0" aria-hidden="true" />
                        </a>
                        <ReportButton
                          compact
                          lead={lead}
                          leadName={lead.full_name}
                          role={membership.role}
                          ownerName={membership.displayName}
                          className="flex w-14 items-center justify-center border-l border-border text-foreground outline-hidden hover:bg-accent focus-visible:bg-accent"
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ),
            )
          )}
        </>
      )}
    </main>
  );
}
