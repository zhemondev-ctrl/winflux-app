// WinFlux AI: authenticated, read-only runtime readiness.
// No user records, secret values, or upstream error bodies are returned.
const PROJECT_REF = "wfsnehebhvygwbtzteys";

function json(body: Record<string, unknown>, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

function publicKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
    if (typeof keys.default === "string" && keys.default.startsWith("sb_publishable_")) {
      return keys.default;
    }
  } catch { /* fallback to injected legacy anon key */ }
  return Deno.env.get("SUPABASE_ANON_KEY") ?? "";
}

Deno.serve(async (req: Request) => {
  if (req.method !== "GET") return json({ ok: false, code: "method_not_allowed" }, 405);
  const authorization = req.headers.get("Authorization") ?? "";
  if (!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization)) {
    return json({ ok: false, code: "unauthorized" }, 401);
  }
  const url = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
  const key = publicKey();
  if (url !== "https://" + PROJECT_REF + ".supabase.co" || !key) {
    return json({ ok: false, code: "backend_unavailable" }, 503);
  }
  const headers = { apikey: key, Authorization: authorization, Accept: "application/json" };
  try {
    // Auth verifies the JWT; never trust claims decoded by the client.
    const auth = await fetch(url + "/auth/v1/user", {
      headers, redirect: "error", signal: AbortSignal.timeout(8000),
    });
    if (!auth.ok) {
      return json({ ok: false, code: auth.status === 401 || auth.status === 403 ? "unauthorized" : "backend_unavailable" },
        auth.status === 401 || auth.status === 403 ? 401 : 503);
    }
    const user = await auth.json();
    if (typeof user.id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(user.id)) {
      return json({ ok: false, code: "unauthorized" }, 401);
    }
    // Use only the caller's own RLS-scoped profile, not a service-role key.
    const query = new URLSearchParams({ select: "id,is_active,approval_status", user_id: "eq." + user.id, limit: "2" });
    const profileResponse = await fetch(url + "/rest/v1/profiles?" + query.toString(), {
      headers, redirect: "error", signal: AbortSignal.timeout(8000),
    });
    if (!profileResponse.ok) return json({ ok: false, code: "backend_unavailable" }, 503);
    const profiles = await profileResponse.json();
    if (!Array.isArray(profiles) || profiles.length !== 1 || profiles[0].is_active !== true || profiles[0].approval_status !== "approved") {
      return json({ ok: false, code: "profile_unavailable" }, 403);
    }
    return json({
      ok: true,
      product: "WinFlux AI",
      contractVersion: 1,
      databaseReachable: true,
      aiConfigured: Boolean(Deno.env.get("OPENAI_API_KEY")?.trim()),
    });
  } catch {
    return json({ ok: false, code: "backend_unavailable" }, 503);
  }
});
