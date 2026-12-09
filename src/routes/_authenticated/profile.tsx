import { MaskedEmail } from "@/components/masked-email";
import { useRef, useState } from "react";
import { createFileRoute, type ErrorComponentProps } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChangePin } from "@/components/change-pin";
import { useLang } from "@/components/lang";
import { NoWorkspace, PageLoading } from "@/components/leads/parts";
import { MemberAvatar } from "@/components/member-avatar";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { LANG_NAMES, LANGS } from "@/lib/i18n";
import { membershipQuery } from "@/lib/leads.queries";
import { avatarPath, avatarProblem } from "@/lib/profile";
import { agentLoginsQuery, myAvatarQuery, myEmailQuery } from "@/lib/profile.queries";
import { USER_FILES_BUCKET } from "@/lib/user-files";

export const Route = createFileRoute("/_authenticated/profile")({
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(membershipQuery(context.userId));
  },
  head: () => ({
    meta: [
      { title: "My profile — WinFlux" },
      { name: "description", content: "Your photo, name, role and sign-in details in WinFlux." },
      { property: "og:title", content: "My profile — WinFlux" },
      {
        property: "og:description",
        content: "Your photo, name, role and sign-in details in WinFlux.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Profile,
  pendingComponent: () => <PageLoading label="Loading your profile…" />,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <main className="mx-auto max-w-2xl px-4 py-16" role="alert">
      <h1 className="text-xl font-semibold text-foreground">Your profile couldn't be loaded</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
    </main>
  ),
  notFoundComponent: () => <main className="p-8 text-foreground">Page not found.</main>,
});

function Profile() {
  const { userId } = Route.useRouteContext();
  const { lang, setLang, t } = useLang();
  const queryClient = useQueryClient();
  const { data: membership } = useSuspenseQuery(membershipQuery(userId));
  const avatar = useQuery(myAvatarQuery(userId));
  const email = useQuery(myEmailQuery(userId));
  const logins = useQuery({ ...agentLoginsQuery(), enabled: membership !== null });
  const myLogin = logins.data?.find((login) => login.user_id === userId);
  const picker = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  if (!membership) return <NoWorkspace />;
  const hasPhoto = Boolean(avatar.data);

  // The photo lives in the person's own private folder; storage rules allow nobody else to write there.
  async function change(file: File | null) {
    const problem = file ? avatarProblem(file) : null;
    if (problem) {
      toast.error(t(problem === "type" ? "profile.photoType" : "profile.photoSize"));
      return;
    }
    setSaving(true);
    try {
      const bucket = supabase.storage.from(USER_FILES_BUCKET);
      const path = avatarPath(userId);
      if (hasPhoto || !file) {
        const { error } = await bucket.remove([path]);
        if (error) throw error;
      }
      if (file) {
        const { error } = await bucket.upload(path, file, { contentType: file.type });
        if (error) throw error;
      }
      toast.success(t(file ? "profile.photoSaved" : "profile.photoRemoved"));
    } catch {
      toast.error(t("profile.photoFailed"));
    } finally {
      await queryClient.invalidateQueries({ queryKey: ["avatar", userId] });
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-5 md:py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground md:text-3xl">
        {t("profile.title")}
      </h1>

      <section
        aria-labelledby="photo-title"
        className="mt-5 rounded-2xl border border-border bg-card p-4"
      >
        <h2 id="photo-title" className="text-sm font-semibold text-foreground">
          {t("profile.photo")}
        </h2>
        <div className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
          <MemberAvatar
            name={membership.displayName}
            url={avatar.data ?? null}
            className="size-20 text-xl"
          />
          <div className="grid min-w-0 gap-2 sm:grid-cols-2">
            <input
              ref={picker}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                event.target.value = "";
                if (file) void change(file);
              }}
            />
            <Button
              type="button"
              className="h-11"
              disabled={saving || avatar.isPending}
              onClick={() => picker.current?.click()}
            >
              {t(hasPhoto ? "profile.change" : "profile.upload")}
            </Button>
            {hasPhoto ? (
              <Button
                type="button"
                variant="outline"
                className="h-11"
                disabled={saving}
                onClick={() => void change(null)}
              >
                {t("profile.remove")}
              </Button>
            ) : null}
          </div>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          {t("profile.photoHint")}
        </p>
      </section>

      <dl className="mt-4 divide-y divide-border rounded-2xl border border-border bg-card">
        <Field label={t("profile.name")} value={membership.displayName}>
          {t("profile.nameGated")}
        </Field>
        <Field
          label={t("profile.role")}
          value={t(membership.role === "manager" ? "role.manager" : "role.agent")}
        />
        <Field label={t("profile.workspace")} value={membership.orgName} />
        <div className="p-4">
          <dt className="text-xs text-muted-foreground">{t("profile.email")}</dt>
          <dd className="mt-0.5 text-base font-medium text-foreground">
            <MaskedEmail email={email.data ?? ""} />
          </dd>
        </div>
        {myLogin ? (
          <Field label={t("profile.loginId")} value={myLogin.login_id} />
        ) : (
          <Field label={t("profile.loginId")} value={t("profile.loginIdNone")} muted>
            {t("profile.loginIdHint")}
          </Field>
        )}
      </dl>
      {myLogin ? <ChangePin mustChange={myLogin.must_change} /> : null}

      <fieldset className="mt-4 rounded-2xl border border-border bg-card p-4">
        <legend className="px-1 text-sm font-semibold text-foreground">{t("nav.language")}</legend>
        <div className="grid grid-cols-2 gap-2">
          {LANGS.map((option) => (
            <Button
              key={option}
              type="button"
              lang={option}
              variant={lang === option ? "default" : "outline"}
              aria-pressed={lang === option}
              className="h-11"
              onClick={() => setLang(option)}
            >
              {LANG_NAMES[option]}
            </Button>
          ))}
        </div>
      </fieldset>
    </main>
  );
}

function Field({
  label,
  value,
  muted,
  children,
}: {
  label: string;
  value: string;
  muted?: boolean;
  children?: string;
}) {
  return (
    <div className="p-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd
        className={`mt-0.5 text-base break-words ${muted ? "text-muted-foreground" : "font-medium text-foreground"}`}
      >
        {value}
      </dd>
      {children ? (
        <dd className="mt-1 text-xs leading-relaxed text-muted-foreground">{children}</dd>
      ) : null}
    </div>
  );
}
