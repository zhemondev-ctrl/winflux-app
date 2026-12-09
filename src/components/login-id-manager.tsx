import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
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
import { formatWhen } from "@/lib/leads";
import { orgMembersQuery } from "@/lib/leads.queries";
import {
  loginIdProblem,
  PIN_LOCK_MINUTES,
  PIN_MESSAGES,
  pinProblem,
  randomPin,
  STARTING_PIN_HOURS,
} from "@/lib/pin-login";
import { provisionAgentLogin } from "@/lib/pin-login.functions";
import { agentLoginsQuery } from "@/lib/profile.queries";

type Member = { user_id: string; display_name: string };

// Command Center, managers only: give an agent a sign-in ID and starting PIN, or reset them.
// The database refuses anyone who is not a manager of that agent's workspace, and any target who
// is not an agent (managers, the owner, yourself).
export function LoginIdManager() {
  const members = useQuery(orgMembersQuery());
  const logins = useQuery(agentLoginsQuery());
  const [editing, setEditing] = useState<Member | null>(null);
  const active = (members.data ?? []).filter((member) => member.active && member.role === "agent");
  const loginOf = (userId: string) => logins.data?.find((login) => login.user_id === userId);

  return (
    <section aria-labelledby="login-ids-title" className="mt-8">
      <h2 id="login-ids-title" className="text-sm font-medium text-muted-foreground">
        Employee sign-in IDs
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        Each agent signs in with a short ID and a 6-digit PIN. Five wrong PINs lock the ID for{" "}
        {PIN_LOCK_MINUTES} minutes; setting a new PIN here unlocks it and signs the agent out
        everywhere. The starting PIN works for {STARTING_PIN_HOURS} hours and only lets the agent
        choose their own PIN. IDs are for agents only.
      </p>
      {members.isPending || logins.isPending ? (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          Loading sign-in IDs…
        </p>
      ) : members.isError || logins.isError ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          The sign-in IDs couldn't be loaded.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-card">
          {active.map((member) => {
            const login = loginOf(member.user_id);
            const locked = login?.locked_until && new Date(login.locked_until) > new Date();
            return (
              <li
                key={member.user_id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {member.display_name}
                  </p>
                  <p className="text-xs leading-relaxed break-words text-muted-foreground">
                    {login
                      ? `ID ${login.login_id} · ${locked ? "locked after wrong PINs" : login.must_change ? "starting PIN not changed yet" : "own PIN set"} · ${login.last_login_at ? `last sign-in ${formatWhen(new Date(login.last_login_at))}` : "never signed in with it"}`
                      : "No sign-in ID yet"}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 shrink-0"
                  onClick={() => setEditing(member)}
                >
                  {login ? "Reset" : "Set up"}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          {editing ? (
            <ProvisionForm
              key={editing.user_id}
              member={editing}
              currentId={loginOf(editing.user_id)?.login_id ?? ""}
              onDone={() => setEditing(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function ProvisionForm({
  member,
  currentId,
  onDone,
}: {
  member: Member;
  currentId: string;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const provision = useServerFn(provisionAgentLogin);
  const [loginId, setLoginId] = useState(currentId);
  const [pin, setPin] = useState(() => randomPin());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const problem = loginIdProblem(loginId) ?? pinProblem(pin);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      const result = await provision({ data: { userId: member.user_id, loginId, pin } });
      if (!result.ok) return setError(PIN_MESSAGES[result.code]);
      await queryClient.invalidateQueries({ queryKey: ["agent-logins"] });
      toast.success(`Sign-in ID saved for ${member.display_name}. Give them the ID and PIN.`);
      onDone();
    } catch {
      setError(PIN_MESSAGES.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Sign-in ID for {member.display_name}</DialogTitle>
        <DialogDescription>
          Note the PIN before saving: it is not shown again. It works for {STARTING_PIN_HOURS} hours
          and must be replaced with the agent's own at first sign-in.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor="provision-id">Employee ID (4–12 letters or numbers)</Label>
        <Input
          id="provision-id"
          value={loginId}
          onChange={(event) => setLoginId(event.target.value)}
          autoCapitalize="none"
          autoComplete="off"
          maxLength={12}
          className="h-11"
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="provision-pin">Starting PIN (6 digits)</Label>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <Input
            id="provision-pin"
            inputMode="numeric"
            autoComplete="off"
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))}
            className="h-11 tracking-widest"
          />
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onClick={() => setPin(randomPin())}
          >
            New PIN
          </Button>
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="h-11" disabled={busy}>
        Save ID and PIN
      </Button>
    </form>
  );
}
