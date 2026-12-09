import { createFileRoute, redirect } from "@tanstack/react-router";

// "My Workspace" became the Today module; old links keep working.
export const Route = createFileRoute("/_authenticated/workspace")({
  beforeLoad: () => {
    throw redirect({ to: "/today", replace: true });
  },
});
