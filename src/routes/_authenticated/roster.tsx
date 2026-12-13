import { useEffect, useState } from "react";
import { createFileRoute, type ErrorComponentProps } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { PhoneCall, RefreshCw } from "lucide-react";
import { useLang } from "@/components/lang";
import { NoWorkspace, PageLoading } from "@/components/leads/parts";
import { MemberAvatar } from "@/components/member-avatar";
import { Button } from "@/components/ui/button";
import { formatWhenIn, localeOf, type MessageKey } from "@/lib/i18n";
import { membershipQuery, orgMembersQuery } from "@/lib/leads.queries";
import {
  callState,
  listIsStale,
  workFreshness,
  type CallState,
  type Freshness,
} from "@/lib/profile";
import { callSignalsQuery, rosterActivityQuery, teamAvatarsQuery } from "@/lib/profile.queries";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/roster")({
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(membershipQuery(context.userId));
  },
  head: () => ({
    meta: [
      { title: "Team roster — WinFlux" },
      { name: "description", content: "Who is on the team and when their work was last recorded." },
      { property: "og:title", content: "Team roster — WinFlux" },
      {
        property: "og:description",
        content: "Who is on the team and when their work was last recorded.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Roster,
  pendingComponent: () => <PageLoading label="Loading the team…" />,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <main className="page" role="alert">
      <h1 className="text-xl font-semibold text-foreground">The roster couldn't be loaded</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
    </main>
  ),
  notFoundComponent: () => <main className="p-8 text-foreground">Page not found.</main>,
});

const FRESH_LABEL: Record<Freshness, MessageKey> = {
  fresh: "roster.fresh",
  recent: "roster.recent",
  stale: "roster.stale",
  none: "roster.none",
};
const CALL_LABEL: Record<CallState, MessageKey> = {
  on_call: "roster.callOn",
  idle: "roster.callIdle",
  unknown: "roster.callUnknown",
};

function Roster() {
  const { userId } = Route.useRouteContext();
  const { lang, t } = useLang();
  const { data: membership } = useSuspenseQuery(membershipQuery(userId));
  const enabled = membership !== null;
  const members = useQuery({ ...orgMembersQuery(), enabled });
  const activity = useQuery({ ...rosterActivityQuery(), enabled });
  // Only a signal from the person's own device counts; none, or an old one, reads as unknown.
  const signals = useQuery({ ...callSignalsQuery(), enabled });
  const photos = useQuery(
    teamAvatarsQuery(
      enabled
        ? (members.data ?? []).filter((member) => member.active).map((member) => member.user_id)
        : [],
    ),
  );
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  if (!membership) return <NoWorkspace />;

  const time = (at: number) =>
    new Date(at).toLocaleTimeString(localeOf(lang), { hour: "numeric", minute: "2-digit" });
  const stale = activity.dataUpdatedAt > 0 && listIsStale(activity.dataUpdatedAt, now);

  return (
    <main className="page">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground md:text-3xl">
            {t("roster.title")}
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {t("roster.intro", { org: membership.orgName })}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-11 shrink-0"
          disabled={activity.isFetching}
          onClick={() => {
            void members.refetch();
            void activity.refetch();
          }}
        >
          <RefreshCw className={cn(activity.isFetching && "animate-spin")} aria-hidden="true" />
          {t("roster.refresh")}
        </Button>
      </div>

      {activity.dataUpdatedAt > 0 ? (
        <p
          role="status"
          className={cn(
            "mt-3 text-xs leading-relaxed",
            stale ? "font-medium text-destructive" : "text-muted-foreground",
          )}
        >
          {t(stale ? "roster.staleData" : "roster.checked", { time: time(activity.dataUpdatedAt) })}
        </p>
      ) : null}
      <p className="mt-3 rounded-xl border border-dashed border-border p-3 text-xs leading-relaxed text-muted-foreground">
        {t("roster.callNote")}
        {membership.role === "manager" ? "" : ` ${t("roster.partial")}`}
      </p>

      {members.isPending || activity.isPending ? (
        <p role="status" aria-live="polite" className="mt-6 text-sm text-muted-foreground">
          {t("roster.loading")}
        </p>
      ) : members.isError || activity.isError ? (
        <div role="alert" className="mt-6 rounded-xl border border-destructive/40 p-6">
          <p className="font-medium text-foreground">{t("roster.loadError")}</p>
        </div>
      ) : (
        <ul className="mt-4 grid gap-2">
          {members.data.map((member) => {
            const last = activity.data[member.user_id] ?? null;
            const freshness = workFreshness(last, new Date(now));
            return (
              <li
                key={member.user_id}
                className={cn(
                  "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-xl border border-border bg-card p-4",
                  !member.active && "opacity-60",
                )}
              >
                <MemberAvatar
                  name={member.display_name}
                  url={member.active ? (photos.data?.[member.user_id] ?? null) : null}
                  className="size-12"
                />
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-foreground">
                    {member.display_name}
                    {member.user_id === userId ? (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        · {t("roster.you")}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t(member.role === "manager" ? "role.manager" : "role.agent")}
                    {member.active ? "" : ` · ${t("roster.inactive")}`}
                  </p>
                  <p className="mt-2 flex items-start gap-2 text-sm leading-relaxed text-foreground">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-1.5 size-2.5 shrink-0 rounded-full",
                        freshness === "fresh" && "bg-primary",
                        freshness === "recent" && "bg-primary/40",
                        freshness === "stale" && "bg-destructive",
                        freshness === "none" && "border border-muted-foreground",
                      )}
                    />
                    <span className="min-w-0 break-words">
                      {t(FRESH_LABEL[freshness])}
                      <span className="block text-xs text-muted-foreground">
                        {last
                          ? t("roster.lastWork", { when: formatWhenIn(lang, new Date(last)) })
                          : t("roster.noWork")}
                      </span>
                    </span>
                  </p>
                  {(() => {
                    const live = callState(signals.data?.[member.user_id] ?? null, new Date(now));
                    return (
                      <p
                        className={
                          live === "on_call"
                            ? "mt-1 inline-flex items-center gap-1.5 rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground"
                            : "mt-1 text-xs text-muted-foreground"
                        }
                      >
                        {live === "on_call" ? (
                          <PhoneCall className="size-3.5 shrink-0" aria-hidden="true" />
                        ) : null}
                        {t(CALL_LABEL[live])}
                      </p>
                    );
                  })()}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
