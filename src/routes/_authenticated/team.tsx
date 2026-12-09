import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { MaskedEmail } from "@/components/masked-email";
import { NotOnTeam } from "@/components/not-on-team";
import { maskEmail } from "@/lib/mask-email";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { teamEmail } from "@/lib/calls";
import { teamAccessQuery } from "@/lib/team-access";

const teamQuery = () =>
  queryOptions({
    queryKey: ["team"],
    queryFn: async () => {
      const { data, error } = await supabase.from("staff_emails").select("email").order("email");
      if (error) throw error;
      return data.map((row) => row.email);
    },
  });

export const Route = createFileRoute("/_authenticated/team")({
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(teamAccessQuery(context.userId));
    context.queryClient.ensureQueryData(teamQuery());
  },
  head: () => ({
    meta: [
      { title: "Team — WinFlux" },
      { name: "description", content: "The people who can see and add company calls." },
      { property: "og:title", content: "Team — WinFlux" },
      { property: "og:description", content: "The people who can see and add company calls." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Team,
  pendingComponent: () => <main className="p-8 text-sm text-muted-foreground">Loading team…</main>,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <main className="mx-auto max-w-2xl px-4 py-16">
      <h1 className="text-xl font-semibold text-foreground">The team couldn't be loaded</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
    </main>
  ),
  notFoundComponent: () => <main className="p-8 text-foreground">Page not found.</main>,
});

function Team() {
  const { userId } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const { data: access } = useSuspenseQuery(teamAccessQuery(userId));
  const { data: emails } = useSuspenseQuery(teamQuery());
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["team"] });

  const add = useMutation({
    mutationFn: async (email: string) => {
      const { error } = await supabase.from("staff_emails").insert({ email });
      if (error) {
        throw new Error(
          error.code === "23505"
            ? "That person is already on the team."
            : "They couldn't be added.",
        );
      }
    },
    onSuccess: async () => {
      await refresh();
      setText("");
      toast.success("Added to the team.");
    },
    onError: (error) => toast.error(error.message),
  });

  const remove = useMutation({
    mutationFn: async (email: string) => {
      const { error } = await supabase.from("staff_emails").delete().eq("email", email);
      if (error) throw error;
    },
    onSuccess: async () => {
      await refresh();
      toast.success("Removed from the team.");
    },
    onError: () => toast.error("They couldn't be removed."),
  });

  if (!access.onTeam) return <NotOnTeam email={access.email} />;

  function submit(event: FormEvent) {
    event.preventDefault();
    const email = teamEmail(text);
    setProblem(email ? null : "Enter a full email address.");
    if (email) add.mutate(email);
  }

  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-background px-4 py-12">
      <Link
        to="/calls"
        className="text-sm text-muted-foreground underline-offset-4 hover:underline"
      >
        ← Call log
      </Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-foreground">Team</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        People who sign in with one of these email addresses can see and add calls.
        {access.manager ? "" : " Only managers can change this list."}
      </p>

      {access.manager ? (
        <form onSubmit={submit} className="mt-6 grid gap-2" noValidate>
          <Label htmlFor="team-email">Add a team member's email</Label>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <Input
              id="team-email"
              type="email"
              autoComplete="off"
              maxLength={254}
              placeholder="name@company.com"
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
            <Button type="submit" disabled={add.isPending}>
              Add
            </Button>
          </div>
          {problem ? (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          ) : null}
        </form>
      ) : null}

      {emails.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-border p-10 text-center">
          <p className="font-medium text-foreground">No team members added yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Managers can already use the call log. Add your staff's emails to let them in.
          </p>
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-border rounded-xl border border-border bg-card">
          {emails.map((email) => (
            <li key={email} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4">
              <MaskedEmail email={email} className="min-w-0 justify-self-start text-sm text-foreground" />
              {access.manager ? (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${maskEmail(email)}`}
                  onClick={() => remove.mutate(email)}
                >
                  <Trash2 />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
