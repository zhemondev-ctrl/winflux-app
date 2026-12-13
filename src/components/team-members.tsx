import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";
import { selectClass } from "@/components/leads/parts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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
import { MemberAvatar } from "@/components/member-avatar";
import { orgMembersQuery } from "@/lib/leads.queries";
import { teamAvatarsQuery } from "@/lib/profile.queries";
import {
  isMemberRole,
  MEMBER_ROLE_LABELS,
  MEMBER_ROLES,
  memberNameProblem,
  TEAM_ERROR_MESSAGES,
  type MemberRole,
  type TeamErrorCode,
} from "@/lib/team";
import { addTeamMember, setMemberActive } from "@/lib/team.functions";

class TeamError extends Error {
  constructor(code: TeamErrorCode) {
    super(TEAM_ERROR_MESSAGES[code]);
  }
}
const messageOf = (error: unknown) =>
  error instanceof TeamError ? error.message : TEAM_ERROR_MESSAGES.failed;

// Command Center, managers only: who is on the team, adding a person and switching one off.
// The database refuses anyone who is not a manager of the workspace.
export function TeamMembers({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const members = useQuery(orgMembersQuery());
  const photos = useQuery(
    teamAvatarsQuery(
      (members.data ?? []).filter((member) => member.active).map((member) => member.user_id),
    ),
  );
  const [adding, setAdding] = useState(false);
  const change = useServerFn(setMemberActive);
  const setActive = useMutation({
    mutationFn: async (input: { userId: string; active: boolean }) => {
      const result = await change({ data: input });
      if (!result.ok) throw new TeamError(result.code);
      return input;
    },
    onSuccess: async (input) => {
      toast.success(input.active ? "Member reactivated." : "Member deactivated.");
      await queryClient.invalidateQueries({ queryKey: ["org-members"] });
    },
    onError: (error) => toast.error(messageOf(error)),
  });

  return (
    <section aria-labelledby="team-members-title" className="mt-8">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h2 id="team-members-title" className="text-sm font-medium text-muted-foreground">
          Team members
        </h2>
        <Button type="button" className="h-11" onClick={() => setAdding(true)}>
          <UserPlus aria-hidden="true" />
          Add member
        </Button>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        A new member signs in with an employee ID and PIN, which you set below after adding them. A
        deactivated member can't sign in or see leads; their past work stays.
      </p>
      {members.isPending ? (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          Loading team members…
        </p>
      ) : members.isError ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          The team couldn't be loaded.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-card">
          {members.data.map((member) => (
            <li
              key={member.user_id}
              className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 p-4"
            >
              <MemberAvatar
                name={member.display_name}
                url={member.active ? (photos.data?.[member.user_id] ?? null) : null}
                className="shrink-0"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {member.display_name}
                  {member.user_id === userId ? " (you)" : ""}
                </p>
                <p className="text-xs text-muted-foreground">
                  {MEMBER_ROLE_LABELS[member.role]} · {member.active ? "Active" : "Deactivated"}
                </p>
              </div>
              {member.user_id === userId ? null : member.active ? (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 shrink-0"
                      disabled={setActive.isPending}
                    >
                      Deactivate
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Deactivate {member.display_name}?</AlertDialogTitle>
                      <AlertDialogDescription>
                        They will no longer be able to sign in or see leads. Leads assigned to them
                        stay assigned until you reassign them. You can reactivate them later.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() => setActive.mutate({ userId: member.user_id, active: false })}
                      >
                        Deactivate
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 shrink-0"
                  disabled={setActive.isPending}
                  onClick={() => setActive.mutate({ userId: member.user_id, active: true })}
                >
                  Reactivate
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          {adding ? <AddMemberForm onDone={() => setAdding(false)} /> : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function AddMemberForm({ onDone }: { onDone: () => void }) {
  const queryClient = useQueryClient();
  const add = useServerFn(addTeamMember);
  const [name, setName] = useState("");
  const [role, setRole] = useState<MemberRole>("agent");
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async (input: { name: string; role: MemberRole }) => {
      const result = await add({ data: input });
      if (!result.ok) throw new TeamError(result.code);
      return input;
    },
    onSuccess: async (input) => {
      toast.success(`${input.name} added. Set their sign-in ID and PIN next.`);
      onDone();
      await queryClient.invalidateQueries({ queryKey: ["org-members"] });
    },
    onError: (failure) => setError(messageOf(failure)),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (save.isPending) return;
    const problem = memberNameProblem(name);
    setError(problem);
    if (!problem) save.mutate({ name: name.trim(), role });
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>Add team member</DialogTitle>
        <DialogDescription>
          The person gets an account with no email. They sign in with the employee ID and PIN you
          set for them afterwards.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor="member-name">Full name</Label>
        <Input
          id="member-name"
          value={name}
          maxLength={120}
          autoComplete="off"
          onChange={(event) => setName(event.target.value)}
          className="h-11"
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="member-role">Role</Label>
        <select
          id="member-role"
          className={`${selectClass} h-11`}
          value={role}
          onChange={(event) => isMemberRole(event.target.value) && setRole(event.target.value)}
        >
          {MEMBER_ROLES.map((option) => (
            <option key={option} value={option}>
              {MEMBER_ROLE_LABELS[option]}
            </option>
          ))}
        </select>
        <p className="text-xs leading-relaxed text-muted-foreground">
          An agent sees only their own leads. A manager sees every lead and can change the team.
        </p>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="h-11" disabled={save.isPending}>
        {save.isPending ? "Adding…" : "Add member"}
      </Button>
    </form>
  );
}
