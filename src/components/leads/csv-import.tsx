import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { createLead, assignLead } from "@/lib/leads.functions";
import { LEAD_ERROR_MESSAGES } from "@/lib/leads";
import { CSV_MAX_BYTES, parseLeadCsv, type ImportRow } from "@/lib/lead-csv";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

type Member = { user_id: string; display_name: string; active: boolean; role: string };
type Row = ImportRow & { id?: string; status?: string; done?: boolean };

export function CsvImport({ members }: { members: Member[] }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const fileVersion = useRef(0);
  const create = useServerFn(createLead);
  const assign = useServerFn(assignLead);
  const client = useQueryClient();
  const agents = members.filter((m) => m.active && m.role === "agent");
  const ready = rows.filter((r) => !r.problem && !r.done);

  async function read(file: File | undefined) {
    const version = ++fileVersion.current;
    setRows([]);
    setError("");
    setStarted(false);
    if (!file) return;
    try {
      if (file.size > CSV_MAX_BYTES) throw new Error("CSV must be at most 1 MB.");
      const parsed = parseLeadCsv(await file.text());
      if (version === fileVersion.current) setRows(parsed);
    } catch (e) {
      if (version === fileVersion.current)
        setError(e instanceof Error ? e.message : "Could not read CSV.");
    }
  }

  async function run() {
    if (lock.current) return;
    if (selected.some((id) => !agents.some((a) => a.user_id === id))) {
      setError("An agent is no longer active. Reopen and select agents again.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setStarted(true);
    setError("");
    const next = rows.map((r) => ({ ...r }));
    let position = 0;
    try {
      for (const row of next) {
        if (row.problem) continue;
        const assignee = selected.length ? selected[position++ % selected.length] : null;
        if (row.done) continue;
        try {
          if (!row.id) {
            const result = await create({
              data: { ...row.lead, nextFollowUpAt: new Date(Date.now() + 86400000).toISOString() },
            });
            if (!result.ok) {
              row.status = LEAD_ERROR_MESSAGES[result.code];
              if (result.code === "duplicate_lead") row.done = true;
              else {
                setRows(next.map((r) => ({ ...r })));
                break;
              }
              setRows(next.map((r) => ({ ...r })));
              continue;
            }
            row.id = result.id;
            row.status = "Created — assignment pending";
            setRows(next.map((r) => ({ ...r })));
          }
          if (assignee) {
            const result = await assign({ data: { leadId: row.id, assigneeId: assignee } });
            if (!result.ok) {
              row.status = `Created; assignment failed: ${LEAD_ERROR_MESSAGES[result.code]}`;
              setRows(next.map((r) => ({ ...r })));
              break;
            }
          }
          row.done = true;
          row.status = assignee
            ? `Assigned to ${agents.find((a) => a.user_id === assignee)?.display_name}`
            : "Created — unassigned";
        } catch {
          row.status = row.id
            ? "Created; assignment response unavailable. Retry assignment or inspect lead."
            : "Save response unavailable. Check Leads before retrying; existing duplicates will be skipped.";
          setRows(next.map((r) => ({ ...r })));
          break;
        }
        setRows(next.map((r) => ({ ...r })));
      }
    } finally {
      lock.current = false;
      setBusy(false);
      void client.invalidateQueries({ queryKey: ["leads"] });
    }
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Import CSV
      </Button>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!lock.current) setOpen(value);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Import leads & assign agents</DialogTitle>
            <DialogDescription>
              Up to 200 rows. Existing leads are skipped, never reassigned. New leads get a
              follow-up due in 24 hours.
            </DialogDescription>
          </DialogHeader>
          <Label htmlFor="lead-csv">CSV file: name, phone, email, source, notes</Label>
          <Input
            id="lead-csv"
            type="file"
            accept=".csv,text/csv"
            disabled={busy}
            onChange={(e) => void read(e.target.files?.[0])}
          />
          <fieldset disabled={busy || started} className="space-y-2">
            <legend className="text-sm font-medium">
              Assign to agents (select several for equal round-robin distribution)
            </legend>
            <p className="text-xs text-muted-foreground">
              Select none to leave new leads unassigned.
            </p>
            {agents.map((a) => (
              <label key={a.user_id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={selected.includes(a.user_id)}
                  onChange={(e) =>
                    setSelected((ids) =>
                      e.target.checked ? [...ids, a.user_id] : ids.filter((id) => id !== a.user_id),
                    )
                  }
                />
                {a.display_name}
              </label>
            ))}
          </fieldset>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {!!rows.length && (
            <>
              <p role="status" className="text-sm">
                {rows.length} rows · {rows.filter((r) => r.problem).length} invalid/duplicate in
                file · {ready.length} remaining
              </p>
              <div className="max-h-64 overflow-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Name / phone</th>
                      <th>Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.row} className="border-t">
                        <td className="p-2">{r.row}</td>
                        <td className="p-2">
                          {r.id ? (
                            <Link to="/leads/$leadId" params={{ leadId: r.id }}>
                              {r.lead.fullName}
                            </Link>
                          ) : (
                            r.lead.fullName
                          )}
                          <br />
                          {r.lead.phone}
                        </td>
                        <td className="p-2">{r.problem ?? r.status ?? "Ready"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Button disabled={busy || ready.length === 0} onClick={() => void run()}>
                {busy
                  ? "Importing… Keep this window open"
                  : started
                    ? "Continue remaining rows"
                    : `Confirm import of ${ready.length} leads`}
              </Button>
              {started && (
                <p className="text-xs text-muted-foreground">
                  Creation and assignment save separately. If assignment fails, continue retries it
                  without creating that lead again. Closing the browser loses this progress; inspect
                  Leads before reimporting.
                </p>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
