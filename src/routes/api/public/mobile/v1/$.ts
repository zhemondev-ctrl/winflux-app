import { createFileRoute } from "@tanstack/react-router";

// The phone app's API. It is under /api/public so the app can reach it without a browser
// sign-in page in front; every handler checks the caller's own session token itself.
const handle = async ({ request, params }: { request: Request; params: { _splat?: string } }) => {
  const { handleMobileRequest } = await import("@/lib/mobile-api.server");
  return handleMobileRequest(request, params._splat ?? "");
};

export const Route = createFileRoute("/api/public/mobile/v1/$")({
  server: { handlers: { GET: handle, POST: handle } },
});
