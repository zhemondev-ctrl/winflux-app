import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import {
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Play,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { NotOnTeam } from "@/components/not-on-team";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import {
  CALL_RECORDINGS_BUCKET,
  callProblem,
  DIRECTION_LABELS,
  DIRECTIONS,
  durationSeconds,
  formatDuration,
  isDirection,
  matchesSearch,
  type Direction,
} from "@/lib/calls";
import { teamAccessQuery } from "@/lib/team-access";
import { storagePath } from "@/lib/user-files";

const callsQuery = () =>
  queryOptions({
    queryKey: ["calls"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("calls")
        .select(
          "id, user_id, staff_name, phone_number, contact_name, direction, called_at, duration_seconds, notes, recording_path",
        )
        .order("called_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return data;
    },
  });

export const Route = createFileRoute("/_authenticated/calls")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const q = search["q"];
    return typeof q === "string" && q !== "" ? { q } : {};
  },
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(teamAccessQuery(context.userId));
    context.queryClient.ensureQueryData(callsQuery());
  },
  head: () => ({
    meta: [
      { title: "Call log — Database Starter" },
      { name: "description", content: "Your company's phone calls in one place." },
      { property: "og:title", content: "Call log — Database Starter" },
      { property: "og:description", content: "Your company's phone calls in one place." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Calls,
  pendingComponent: () => <main className="p-8 text-sm text-muted-foreground">Loading calls…</main>,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <main className="mx-auto max-w-2xl px-4 py-16">
      <h1 className="text-xl font-semibold text-foreground">The call log couldn't be loaded</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
    </main>
  ),
  notFoundComponent: () => <main className="p-8 text-foreground">Page not found.</main>,
});

const DIRECTION_ICONS = {
  incoming: PhoneIncoming,
  outgoing: PhoneOutgoing,
  missed: PhoneMissed,
} as const;

// Value for a date-and-time box, in the phone's own time zone.
function localNow(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

type NewCall = {
  phoneNumber: string;
  contactName: string;
  direction: Direction;
  calledAt: string;
  minutes: string;
  seconds: string;
  notes: string;
  recording: File | null;
};

function Calls() {
  const { userId } = Route.useRouteContext();
  const { q = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const { data: access } = useSuspenseQuery(teamAccessQuery(userId));
  const { data: calls } = useSuspenseQuery(callsQuery());
  const [adding, setAdding] = useState(false);
  const [toDelete, setToDelete] = useState<(typeof calls)[number] | null>(null);
  const [playing, setPlaying] = useState<{ id: string; url: string } | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["calls"] });

  const add = useMutation({
    mutationFn: async (call: NewCall) => {
      let recordingPath: string | null = null;
      if (call.recording) {
        recordingPath = storagePath(userId, call.recording.name, Date.now());
        const { error } = await supabase.storage
          .from(CALL_RECORDINGS_BUCKET)
          .upload(recordingPath, call.recording, {
            ...(call.recording.type ? { contentType: call.recording.type } : {}),
          });
        if (error) throw new Error("The recording couldn't be attached.");
      }
      const { error } = await supabase.from("calls").insert({
        user_id: userId,
        phone_number: call.phoneNumber.trim(),
        contact_name: call.contactName.trim(),
        direction: call.direction,
        called_at: new Date(call.calledAt).toISOString(),
        duration_seconds:
          call.direction === "missed" ? 0 : (durationSeconds(call.minutes, call.seconds) ?? 0),
        notes: call.notes.trim(),
        recording_path: recordingPath,
      });
      if (error) {
        if (recordingPath) await supabase.storage.from(CALL_RECORDINGS_BUCKET).remove([recordingPath]);
        throw new Error("The call couldn't be saved.");
      }
    },
    onSuccess: async () => {
      await refresh();
      setAdding(false);
      toast.success("Call added.");
    },
    onError: (error) => toast.error(error.message),
  });

  const remove = useMutation({
    mutationFn: async (call: { id: string; recording_path: string | null }) => {
      const { error } = await supabase.from("calls").delete().eq("id", call.id);
      if (error) throw error;
      if (call.recording_path) {
        await supabase.storage.from(CALL_RECORDINGS_BUCKET).remove([call.recording_path]);
      }
    },
    onSuccess: async () => {
      await refresh();
      toast.success("Call deleted.");
    },
    onError: () => toast.error("The call couldn't be deleted."),
  });

  async function play(id: string, path: string) {
    if (playing?.id === id) return setPlaying(null);
    const { data, error } = await supabase.storage
      .from(CALL_RECORDINGS_BUCKET)
      .createSignedUrl(path, 600);
    if (error || !data) return void toast.error("The recording couldn't be opened.");
    setPlaying({ id, url: data.signedUrl });
  }

  if (!access.onTeam) return <NotOnTeam email={access.email} />;

  const shown = calls.filter((call) => matchesSearch(call, q));

  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-background px-4 py-12">
      <div className="flex gap-4 text-sm text-muted-foreground">
        <Link to="/" className="underline-offset-4 hover:underline">
          ← Home
        </Link>
        <Link to="/team" className="underline-offset-4 hover:underline">
          Team
        </Link>
      </div>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Call log</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Every call your team has added. Everyone on the team can see them.
          </p>
        </div>
        <Button onClick={() => setAdding(true)}>
          <Plus />
          Add call
        </Button>
      </div>

      <div className="relative mt-6">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          aria-label="Search calls"
          placeholder="Search by number, name or notes"
          className="pl-9"
          value={q}
          onChange={(event) =>
            navigate({
              to: ".",
              search: event.target.value ? { q: event.target.value } : {},
              replace: true,
            })
          }
        />
      </div>

      {shown.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-border p-10 text-center">
          <p className="font-medium text-foreground">
            {calls.length === 0 ? "No calls yet" : "No calls match your search"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {calls.length === 0
              ? "Add a call after you finish it to start the log."
              : "Try a different number or name."}
          </p>
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-border rounded-xl border border-border bg-card">
          {shown.map((call) => {
            const direction = isDirection(call.direction) ? call.direction : "incoming";
            const Icon = DIRECTION_ICONS[direction];
            const canDelete = access.manager || call.user_id === userId;
            return (
              <li key={call.id} className="p-4">
                <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
                  <Icon
                    className={`mt-0.5 size-5 shrink-0 ${direction === "missed" ? "text-destructive" : "text-muted-foreground"}`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {call.contact_name || call.phone_number}
                    </p>
                    {call.contact_name ? (
                      <p className="truncate text-sm text-muted-foreground">{call.phone_number}</p>
                    ) : null}
                    <p className="mt-1 text-xs text-muted-foreground">
                      {DIRECTION_LABELS[direction]}
                      {direction === "missed" ? "" : ` · ${formatDuration(call.duration_seconds)}`}
                      {` · ${new Date(call.called_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      Added by {call.staff_name || "a team member"}
                    </p>
                    {call.notes ? (
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm text-foreground">
                        {call.notes}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    {call.recording_path ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Play recording of call with ${call.contact_name || call.phone_number}`}
                        onClick={() => call.recording_path && play(call.id, call.recording_path)}
                      >
                        <Play />
                      </Button>
                    ) : null}
                    {canDelete ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete call with ${call.contact_name || call.phone_number}`}
                        onClick={() => setToDelete(call)}
                      >
                        <Trash2 />
                      </Button>
                    ) : null}
                  </div>
                </div>
                {playing?.id === call.id ? (
                  <audio controls autoPlay src={playing.url} className="mt-3 w-full">
                    <track kind="captions" />
                  </audio>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add a call</DialogTitle>
            <DialogDescription>Fill this in after the call ends.</DialogDescription>
          </DialogHeader>
          {adding ? <AddCallForm saving={add.isPending} onSave={(call) => add.mutate(call)} /> : null}
        </DialogContent>
      </Dialog>

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this call?</AlertDialogTitle>
            <AlertDialogDescription>
              The call with {toDelete?.contact_name || toDelete?.phone_number} and its recording
              will be removed for good.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep call</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (toDelete) remove.mutate(toDelete);
                setToDelete(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}

function AddCallForm({ saving, onSave }: { saving: boolean; onSave: (call: NewCall) => void }) {
  const [call, setCall] = useState<NewCall>(() => ({
    phoneNumber: "",
    contactName: "",
    direction: "incoming",
    calledAt: localNow(),
    minutes: "",
    seconds: "",
    notes: "",
    recording: null,
  }));
  const [problem, setProblem] = useState<string | null>(null);
  const set = (patch: Partial<NewCall>) => setCall((current) => ({ ...current, ...patch }));

  function submit(event: FormEvent) {
    event.preventDefault();
    const found =
      callProblem(call) ??
      (Number.isNaN(new Date(call.calledAt).getTime()) ? "Choose when the call happened." : null);
    setProblem(found);
    if (!found) onSave(call);
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid gap-2">
        <Label htmlFor="call-phone">Phone number</Label>
        <Input
          id="call-phone"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          maxLength={30}
          value={call.phoneNumber}
          onChange={(event) => set({ phoneNumber: event.target.value })}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="call-contact">Name (optional)</Label>
        <Input
          id="call-contact"
          maxLength={120}
          value={call.contactName}
          onChange={(event) => set({ contactName: event.target.value })}
        />
      </div>
      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium text-foreground">Type of call</legend>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {DIRECTIONS.map((direction) => (
            <Button
              key={direction}
              type="button"
              variant={call.direction === direction ? "default" : "outline"}
              aria-pressed={call.direction === direction}
              onClick={() => set({ direction })}
            >
              {DIRECTION_LABELS[direction]}
            </Button>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-2">
        <Label htmlFor="call-when">When</Label>
        <Input
          id="call-when"
          type="datetime-local"
          value={call.calledAt}
          onChange={(event) => set({ calledAt: event.target.value })}
        />
      </div>
      {call.direction === "missed" ? null : (
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-2">
            <Label htmlFor="call-minutes">Minutes</Label>
            <Input
              id="call-minutes"
              inputMode="numeric"
              maxLength={4}
              placeholder="0"
              value={call.minutes}
              onChange={(event) => set({ minutes: event.target.value })}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="call-seconds">Seconds</Label>
            <Input
              id="call-seconds"
              inputMode="numeric"
              maxLength={2}
              placeholder="0"
              value={call.seconds}
              onChange={(event) => set({ seconds: event.target.value })}
            />
          </div>
        </div>
      )}
      <div className="grid gap-2">
        <Label htmlFor="call-notes">Notes (optional)</Label>
        <Textarea
          id="call-notes"
          rows={3}
          maxLength={2000}
          value={call.notes}
          onChange={(event) => set({ notes: event.target.value })}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="call-recording">Recording (optional, up to 50 MB)</Label>
        <Input
          id="call-recording"
          type="file"
          accept="audio/*,.amr,.3gp,.m4a,.mp3,.wav,.ogg,.aac"
          onChange={(event) => set({ recording: event.target.files?.[0] ?? null })}
        />
      </div>
      {problem ? (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save call"}
        </Button>
      </DialogFooter>
    </form>
  );
}
