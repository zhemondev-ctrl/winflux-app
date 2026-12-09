// Employee ID + PIN sign-in for the native Android app: the same check as the sign-in page
// (`signInWithPin`), reachable as plain JSON. Open to signed-out callers by nature; the database
// counts wrong tries per ID and locks it.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { loginIdProblem, normalizeLoginId, PIN_LOGIN_ENABLED } from "@/lib/pin-login";

const input = z.object({
  loginId: z
    .string()
    .max(40)
    .refine((value) => loginIdProblem(value) === null),
  pin: z.string().regex(/^[0-9]{6}$/),
});
const noStore = { "Cache-Control": "no-store" };

export const Route = createFileRoute("/api/public/mobile/pin-sign-in")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!PIN_LOGIN_ENABLED)
          return Response.json({ ok: false, code: "not_enabled" }, { headers: noStore });
        const parsed = input.safeParse(await request.json().catch(() => null));
        // A malformed ID or PIN gets the same answer as a wrong one.
        if (!parsed.success)
          return Response.json({ ok: false, code: "invalid" }, { headers: noStore });
        const { signInWithPin } = await import("@/lib/pin-login.server");
        const result = await signInWithPin(
          normalizeLoginId(parsed.data.loginId),
          parsed.data.pin,
        );
        return Response.json(result, { headers: noStore });
      },
    },
  },
});
