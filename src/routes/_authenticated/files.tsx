import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Download, FileText, Trash2, Upload } from "lucide-react";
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
import { supabase } from "@/integrations/supabase/client";
import { saveUploadCopies } from "@/lib/upload-copies.functions";
import {
  displayName,
  formatBytes,
  storagePath,
  uploadProblem,
  USER_FILES_BUCKET,
} from "@/lib/user-files";

const filesQuery = (userId: string) =>
  queryOptions({
    queryKey: ["user-files", userId],
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from(USER_FILES_BUCKET)
        .list(userId, { limit: 200, sortBy: { column: "created_at", order: "desc" } });
      if (error) throw error;
      return data
        .filter((f) => f.id !== null)
        .map((f) => ({
          storedName: f.name,
          name: displayName(f.name),
          size: typeof f.metadata?.["size"] === "number" ? (f.metadata["size"] as number) : 0,
          createdAt: f.created_at,
        }));
    },
  });

export const Route = createFileRoute("/_authenticated/files")({
  loader: ({ context }) => context.queryClient.ensureQueryData(filesQuery(context.userId)),
  head: () => ({
    meta: [
      { title: "Your files — WinFlux" },
      { name: "description", content: "Upload, download and remove your private files." },
      { property: "og:title", content: "Your files — WinFlux" },
      { property: "og:description", content: "Upload, download and remove your private files." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Files,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <main className="mx-auto max-w-2xl px-4 py-16">
      <h1 className="text-xl font-semibold text-foreground">Your files couldn't be loaded</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
    </main>
  ),
  notFoundComponent: () => <main className="p-8 text-foreground">Page not found.</main>,
});

function Files() {
  const { userId } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const { data: files } = useSuspenseQuery(filesQuery(userId));
  const input = useRef<HTMLInputElement>(null);
  const [toDelete, setToDelete] = useState<{ storedName: string; name: string } | null>(null);

  const saveCopies = useServerFn(saveUploadCopies);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["user-files", userId] });

  const upload = useMutation({
    mutationFn: async (picked: File[]) => {
      let done = 0;
      for (const file of picked) {
        const problem = uploadProblem(file);
        if (problem) {
          toast.error(problem);
          continue;
        }
        const path = storagePath(userId, file.name, Date.now());
        const { error } = await supabase.storage.from(USER_FILES_BUCKET).upload(path, file, {
          ...(file.type ? { contentType: file.type } : {}),
        });
        if (error) {
          toast.error(`"${file.name}" couldn't be uploaded.`);
          continue;
        }
        done += 1;
        try {
          const { failed } = await saveCopies({
            data: { storedName: path.slice(userId.length + 1) },
          });
          if (failed.length > 0) {
            toast.warning(`"${file.name}" was uploaded, but not copied to ${failed.join(" or ")}.`);
          }
        } catch {
          toast.warning(`"${file.name}" was uploaded, but its backup copy failed.`);
        }
      }
      return done;
    },
    onSuccess: async (done) => {
      await refresh();
      if (done > 0) toast.success(done === 1 ? "File uploaded." : `${done} files uploaded.`);
    },
  });

  const remove = useMutation({
    mutationFn: async (storedName: string) => {
      const { error } = await supabase.storage
        .from(USER_FILES_BUCKET)
        .remove([`${userId}/${storedName}`]);
      if (error) throw error;
    },
    onSuccess: async () => {
      await refresh();
      toast.success("File deleted.");
    },
    onError: () => toast.error("The file couldn't be deleted."),
  });

  async function download(storedName: string, name: string) {
    const { data, error } = await supabase.storage
      .from(USER_FILES_BUCKET)
      .createSignedUrl(`${userId}/${storedName}`, 60, { download: name });
    if (error || !data) {
      toast.error("The file couldn't be downloaded.");
      return;
    }
    window.location.assign(data.signedUrl);
  }

  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-background px-4 py-12">
      <Link to="/" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
        ← Home
      </Link>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Your files</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Only you can see these. Up to 20 MB per file.
          </p>
        </div>
        <Button disabled={upload.isPending} onClick={() => input.current?.click()}>
          <Upload />
          {upload.isPending ? "Uploading…" : "Upload files"}
        </Button>
        <input
          ref={input}
          type="file"
          multiple
          aria-label="Choose files to upload"
          className="sr-only"
          onChange={(event) => {
            const picked = Array.from(event.target.files ?? []);
            event.target.value = "";
            if (picked.length > 0) upload.mutate(picked);
          }}
        />
      </div>

      {files.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-border p-10 text-center">
          <p className="font-medium text-foreground">No files yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Upload your first file to see it here.
          </p>
        </div>
      ) : (
        <ul className="mt-8 divide-y divide-border rounded-xl border border-border bg-card">
          {files.map((file) => (
            <li
              key={file.storedName}
              className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 p-4"
            >
              <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{file.name}</p>
                <p className="text-xs text-muted-foreground">
                  {formatBytes(file.size)}
                  {file.createdAt ? ` · ${new Date(file.createdAt).toLocaleDateString()}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Download ${file.name}`}
                  onClick={() => download(file.storedName, file.name)}
                >
                  <Download />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${file.name}`}
                  onClick={() => setToDelete(file)}
                >
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this file?</AlertDialogTitle>
            <AlertDialogDescription>
              "{toDelete?.name}" will be removed for good.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep file</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (toDelete) remove.mutate(toDelete.storedName);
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
