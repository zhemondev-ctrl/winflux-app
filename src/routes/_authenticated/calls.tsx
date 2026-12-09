import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Link2,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Play,
  Plus,
  Search,
  SearchX,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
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
  recordingLink,
  sharedRecordingId,
  type Direction,
} from "@/lib/calls";
import { callAccessQuery } from "@/lib/team-access";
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
  validateSearch: (search: Record<string, unknown>): { q?: string; recording?: string } => {
    const q = search["q"];
    const recording = sharedRecordingId(search["recording"]);
    return {
      ...(typeof q === "string" && q !== "" ? { q } : {}),
      ...(recording ? { recording } : {}),
    };
  },
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(callAccessQuery(context.userId));
    context.queryClient.ensureQueryData(callsQuery());
  },
  head: () => ({
    meta: [
      { title: "Call log — WinFlux" },
      { name: "description", content: "Your company's phone calls in one place." },
      { property: "og:title", content: "Call log — WinFlux" },
      { property: "og:description", content: "Your company's phone calls in one place." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Calls,
  pendingComponent: () => (
    <main className="page text-sm text-muted-foreground">Loading calls…</main>
  ),
  errorComponent: ({ error }: ErrorComponentProps) => (
    <main className="page">
      <h1 className="text-xl font-semibold text-foreground">The call log couldn't be loaded</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
    </main>
  ),
  notFoundComponent: () => <main className="p-8 text-foreground">Page not found.</main>,
});

// A clearly visible keyboard focus outline, shared by the controls on this page.
const FOCUS =
  "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background";
const NAV_LINK = `inline-flex min-h-11 items-center rounded-md px-2 underline-offset-4 hover:text-foreground hover:underline ${FOCUS}`;
// Text boxes are taller on phones so they are easy to tap.
const FIELD = `h-11 sm:h-10 ${FOCUS}`;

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
  const { q = "", recording } = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const { data: access } = useSuspenseQuery(callAccessQuery(userId));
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
        if (recordingPath)
          await supabase.storage.from(CALL_RECORDINGS_BUCKET).remove([recordingPath]);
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

  // The recording is fetched with the listener's own sign-in and played from the browser's memory,
  // never through a signed link, which would keep working after the listener leaves the team.
  async function openRecording(id: string, path: string) {
    const { data, error } = await supabase.storage.from(CALL_RECORDINGS_BUCKET).download(path);
    if (error || !data) return void toast.error("The recording couldn't be opened.");
    setPlaying({ id, url: URL.createObjectURL(data) });
  }
  const playingUrl = playing?.url;
  useEffect(() => () => void (playingUrl && URL.revokeObjectURL(playingUrl)), [playingUrl]);

  async function play(id: string, path: string) {
    if (playing?.id === id) return setPlaying(null);
    await openRecording(id, path);
  }

  // The copied link holds no access of its own: it opens this page, which asks for a team sign-in.
  async function copyLink(callId: string) {
    try {
      await navigator.clipboard.writeText(recordingLink(window.location.origin, callId));
    } catch {
      return void toast.error("The link couldn't be copied. Check that copying is allowed.");
    }
    toast.success(
      "Recording link copied. Only the person who added the call and your managers can open it.",
    );
  }

  // Arriving from a copied link: open that recording once, if this person may still see it.
  const openedLink = useRef<string | null>(null);
  useEffect(() => {
    if (!recording || !access.member || openedLink.current === recording) return;
    openedLink.current = recording;
    const call = calls.find((item) => item.id === recording);
    if (!call?.recording_path) return void toast.error("That recording is no longer available.");
    void openRecording(call.id, call.recording_path).then(() =>
      document.getElementById(`call-${call.id}`)?.scrollIntoView({ block: "center" }),
    );
  }, [recording, access.member, calls]);

  if (!access.member) {
    return (
      <main className="page page-narrow">
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-foreground">
          The call log is for active workspace members
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your account isn't an active member of a workspace, so no calls are shown. Ask your
          manager to add you; after that you can see and add your own calls here.
        </p>
      </main>
    );
  }

  const shown = calls.filter((call) => matchesSearch(call, q));
  const setSearch = (value: string) =>
    navigate({ to: ".", search: value ? { q: value } : {}, replace: true });

  return (
    <main className="page page-narrow pb-24! sm:pb-10!">
      <nav aria-label="Pages" className="-mx-2 flex gap-2 text-sm text-muted-foreground">
        <Link to="/team" className={NAV_LINK}>
          Team
        </Link>
      </nav>
      <div className="mt-2 sm:mt-4 sm:flex sm:items-end sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Call log
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {access.manager
              ? "Every call added in your workspace. Agents see only their own."
              : "The calls you have added. Your workspace's managers can see them too."}
          </p>
        </div>
        {/* Pinned within thumb reach on phones, in the heading row on wider screens. */}
        <Button
          data-floating-action
          onClick={() => setAdding(true)}
          className={`fixed inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 h-12 text-base shadow-lg sm:static sm:h-10 sm:shrink-0 sm:text-sm sm:shadow ${FOCUS}`}
        >
          <Plus />
          Add call
        </Button>
      </div>

      <div className="relative mt-5 sm:mt-6">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          aria-label="Search calls"
          placeholder="Search by number, name or notes"
          enterKeyHint="search"
          className={`h-12 bg-card pl-10 pr-12 sm:h-11 [&::-webkit-search-cancel-button]:hidden ${FOCUS}`}
          value={q}
          onChange={(event) => setSearch(event.target.value)}
        />
        {q ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Clear search"
            className={`absolute right-0.5 top-1/2 size-11 -translate-y-1/2 text-muted-foreground sm:size-10 ${FOCUS}`}
            onClick={() => setSearch("")}
          >
            <X />
          </Button>
        ) : null}
      </div>

      <p role="status" className="mt-3 text-xs text-muted-foreground">
        {calls.length === 0
          ? ""
          : q
            ? `${shown.length} of ${calls.length} ${calls.length === 1 ? "call" : "calls"} match`
            : `${calls.length} ${calls.length === 1 ? "call" : "calls"}`}
      </p>

      {shown.length === 0 ? (
        <div className="mt-3 flex flex-col items-center rounded-xl border border-dashed border-border px-6 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            {calls.length === 0 ? (
              <Phone className="size-5" aria-hidden="true" />
            ) : (
              <SearchX className="size-5" aria-hidden="true" />
            )}
          </span>
          <p className="mt-4 font-medium text-foreground">
            {calls.length === 0 ? "No calls yet" : "No calls match your search"}
          </p>
          <p className="mt-1 max-w-xs text-sm text-muted-foreground">
            {calls.length === 0
              ? "Add a call after you finish it to start the log."
              : "Try a different number or name."}
          </p>
          {calls.length === 0 ? (
            // Phones already show the pinned "Add call" button.
            <Button
              variant="outline"
              className={`mt-5 hidden h-10 sm:inline-flex ${FOCUS}`}
              onClick={() => setAdding(true)}
            >
              <Plus />
              Add call
            </Button>
          ) : (
            <Button
              variant="outline"
              className={`mt-5 h-11 sm:h-10 ${FOCUS}`}
              onClick={() => setSearch("")}
            >
              Clear search
            </Button>
          )}
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {shown.map((call) => {
            const direction = isDirection(call.direction) ? call.direction : "incoming";
            const Icon = DIRECTION_ICONS[direction];
            const canDelete = access.manager || call.user_id === userId;
            const missed = direction === "missed";
            return (
              <li key={call.id} id={`call-${call.id}`} className="px-3 py-3 sm:px-4 sm:py-4">
                <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
                  <span
                    className={`mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full ${missed ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"}`}
                  >
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold leading-6 text-foreground">
                      {call.contact_name || call.phone_number}
                    </p>
                    {call.contact_name ? (
                      <p className="truncate text-sm text-muted-foreground">{call.phone_number}</p>
                    ) : null}
                    <p className="mt-1 text-sm text-muted-foreground">
                      <span
                        className={
                          missed ? "font-medium text-destructive" : "font-medium text-foreground"
                        }
                      >
                        {DIRECTION_LABELS[direction]}
                      </span>
                      {missed ? "" : ` · ${formatDuration(call.duration_seconds)}`}
                      {` · ${new Date(call.called_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      Added by {call.staff_name || "a team member"}
                    </p>
                  </div>
                  <div className="-mr-1 flex shrink-0">
                    {call.recording_path ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        className={`size-11 [&_svg]:size-5 ${FOCUS}`}
                        aria-label={`Play recording of call with ${call.contact_name || call.phone_number}`}
                        aria-pressed={playing?.id === call.id}
                        onClick={() => call.recording_path && play(call.id, call.recording_path)}
                      >
                        <Play />
                      </Button>
                    ) : null}
                    {call.recording_path ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        className={`size-11 [&_svg]:size-5 ${FOCUS}`}
                        title="Copy a link to this recording (opens only for its author and your managers)"
                        aria-label={`Copy link to recording of call with ${call.contact_name || call.phone_number}`}
                        onClick={() => copyLink(call.id)}
                      >
                        <Link2 />
                      </Button>
                    ) : null}
                    {canDelete ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        className={`size-11 text-muted-foreground hover:text-destructive [&_svg]:size-5 ${FOCUS}`}
                        aria-label={`Delete call with ${call.contact_name || call.phone_number}`}
                        onClick={() => setToDelete(call)}
                      >
                        <Trash2 />
                      </Button>
                    ) : null}
                  </div>
                </div>
                {call.notes ? (
                  <p className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-muted px-3 py-2 text-sm text-foreground sm:ml-[3.25rem]">
                    {call.notes}
                  </p>
                ) : null}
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
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add a call</DialogTitle>
            <DialogDescription>Fill this in after the call ends.</DialogDescription>
          </DialogHeader>
          {adding ? (
            <AddCallForm saving={add.isPending} onSave={(call) => add.mutate(call)} />
          ) : null}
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
          className={FIELD}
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
          className={FIELD}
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
              className={`h-11 px-2 sm:h-10 ${FOCUS}`}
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
          className={FIELD}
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
              className={FIELD}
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
              className={FIELD}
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
          className={FOCUS}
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
          className={FIELD}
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
        <Button
          type="submit"
          disabled={saving}
          className={`h-12 w-full text-base sm:h-10 sm:w-auto sm:text-sm ${FOCUS}`}
        >
          {saving ? "Saving…" : "Save call"}
        </Button>
      </DialogFooter>
    </form>
  );
}
