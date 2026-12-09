import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  fromLocalInput,
  leadErrors,
  LEAD_LIMITS,
  normalizePhone,
  type LeadField,
  type LeadInput,
} from "@/lib/leads";

const EMPTY: LeadInput = { fullName: "", phone: "", email: "", source: "", notes: "" };

export function LeadForm({
  initial = EMPTY,
  withFollowUp = false,
  submitLabel,
  saving,
  serverError,
  onSubmit,
}: {
  initial?: LeadInput;
  withFollowUp?: boolean;
  submitLabel: string;
  saving: boolean;
  serverError: string | null;
  onSubmit: (lead: LeadInput, nextFollowUpAt: string | null) => void;
}) {
  const [lead, setLead] = useState<LeadInput>(initial);
  const [followUp, setFollowUp] = useState("");
  const [errors, setErrors] = useState<Partial<Record<LeadField, string>>>({});
  const set = (patch: Partial<LeadInput>) => setLead((current) => ({ ...current, ...patch }));
  const stored = normalizePhone(lead.phone);

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = leadErrors(lead);
    setErrors(found);
    const first = (Object.keys(found) as LeadField[])[0];
    if (first) {
      document.getElementById(`lead-${first}`)?.focus();
      return;
    }
    onSubmit(lead, withFollowUp ? fromLocalInput(followUp) : null);
  }

  const field = (name: LeadField) => ({
    id: `lead-${name}`,
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name]
      ? `lead-${name}-error`
      : name === "phone"
        ? "lead-phone-hint"
        : undefined,
  });
  const problem = (name: LeadField) =>
    errors[name] ? (
      <p id={`lead-${name}-error`} role="alert" className="text-sm text-destructive">
        {errors[name]}
      </p>
    ) : null;

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid gap-2">
        <Label htmlFor="lead-fullName">Name</Label>
        <Input
          {...field("fullName")}
          autoComplete="off"
          maxLength={LEAD_LIMITS.name}
          value={lead.fullName}
          onChange={(event) => set({ fullName: event.target.value })}
        />
        {problem("fullName")}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="lead-phone">Phone number</Label>
        <Input
          {...field("phone")}
          type="tel"
          inputMode="tel"
          autoComplete="off"
          maxLength={LEAD_LIMITS.phone}
          placeholder="01712345678 or +44 7700 900123"
          value={lead.phone}
          onChange={(event) => set({ phone: event.target.value })}
        />
        <p id="lead-phone-hint" className="text-xs text-muted-foreground">
          {stored
            ? `Will be saved as ${stored}`
            : "Bangladesh mobiles can start with 01. Other countries need + and the country code."}
        </p>
        {problem("phone")}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="lead-email">Email (optional)</Label>
        <Input
          {...field("email")}
          type="email"
          inputMode="email"
          autoComplete="off"
          maxLength={LEAD_LIMITS.email}
          value={lead.email}
          onChange={(event) => set({ email: event.target.value })}
        />
        {problem("email")}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="lead-source">Source (optional)</Label>
        <Input
          {...field("source")}
          autoComplete="off"
          maxLength={LEAD_LIMITS.source}
          placeholder="Referral, Facebook, walk-in…"
          value={lead.source}
          onChange={(event) => set({ source: event.target.value })}
        />
        {problem("source")}
      </div>
      {withFollowUp ? (
        <div className="grid gap-2">
          <Label htmlFor="lead-follow-up">Next follow-up (optional)</Label>
          <Input
            id="lead-follow-up"
            type="datetime-local"
            value={followUp}
            onChange={(event) => setFollowUp(event.target.value)}
          />
        </div>
      ) : null}
      <div className="grid gap-2">
        <Label htmlFor="lead-notes">Notes (optional)</Label>
        <Textarea
          {...field("notes")}
          rows={3}
          maxLength={LEAD_LIMITS.notes}
          value={lead.notes}
          onChange={(event) => set({ notes: event.target.value })}
        />
        {problem("notes")}
      </div>
      {serverError ? (
        <p
          role="alert"
          className="rounded-md border border-destructive/40 p-3 text-sm text-destructive"
        >
          {serverError}
        </p>
      ) : null}
      <Button type="submit" disabled={saving} className="justify-self-end">
        {saving ? "Saving…" : submitLabel}
      </Button>
    </form>
  );
}
