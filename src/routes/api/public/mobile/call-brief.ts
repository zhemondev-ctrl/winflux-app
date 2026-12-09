// Before-call AI guidance for the native Android app. Needs the caller's own session as a bearer
// token; the lead is read under that session, so an agent only gets a brief for a lead they may see.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const input = z.object({ leadId: z.uuid(), language: z.enum(["en", "bn"]), review: z.object({ note: z.string().trim().min(1).max(2000), result: z.enum(["connected", "no_answer", "phone_off", "callback"]) }).optional() });
const noStore = { "Cache-Control": "no-store" };

export const Route = createFileRoute("/api/public/mobile/call-brief")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { clientForBearer, callBriefFor } = await import("@/lib/mobile-api.server");
        const supabase = await clientForBearer(request);
        if (!supabase)
          return Response.json(
            { ok: false, reason: "unauthorized" },
            { status: 401, headers: noStore },
          );
        const parsed = input.safeParse(await request.json().catch(() => null));
        if (!parsed.success)
          return Response.json(
            { ok: false, reason: "invalid" },
            { status: 400, headers: noStore },
          );
        const result = await callBriefFor(supabase, parsed.data.leadId, parsed.data.language, parsed.data.review);
        return Response.json(result.ok && parsed.data.review ? { ...result, reviewed: true } : result, { headers: noStore });
      },
    },
  },
});
