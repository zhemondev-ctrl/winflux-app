import { fireEvent, render, screen, within } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LangProvider } from "@/components/lang";
import { OperatingPlanPanel, type PlanState } from "@/components/leads/operating-plan-panel";
import { buildOperationalPlan, type LeadNode } from "@/lib/operating-plan";

const now = new Date(2026, 11, 9, 9, 0);
const hours = (n: number) => new Date(now.getTime() + n * 3_600_000).toISOString();
const lead = (id: string, changes: Partial<LeadNode> = {}): LeadNode => ({
  id,
  full_name: `Client ${id}`,
  stage: "contacted",
  assigned_to: "agent-1",
  next_follow_up_at: hours(48),
  next_action: "call_back",
  last_activity_at: hours(-24),
  created_at: hours(-240),
  do_not_contact: false,
  ...changes,
});
const ready = (leads: LeadNode[], total = leads.length): PlanState => ({
  status: "ready",
  plan: buildOperationalPlan({ leads, total, userId: "manager-1", role: "manager", now }),
});

async function show(state: PlanState, manager = true) {
  const rootRoute = createRootRoute({
    component: () => (
      <LangProvider>
        <OperatingPlanPanel
          state={state}
          manager={manager}
          userId="manager-1"
          nameOf={(id) => (id === "agent-1" ? "Soniya" : null)}
        />
      </LangProvider>
    ),
  });
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  // The test router has one page; the app's registered router type does not apply to it.
  render(<RouterProvider router={router as never} />);
  await screen.findByRole("heading", { level: 2 });
}

afterEach(() => window.localStorage.clear());

describe("operational plan panel", () => {
  it("links each recommendation to its lead, with owner, review time and approval note", async () => {
    await show(
      ready([lead("11", { assigned_to: null }), lead("22", { next_follow_up_at: hours(-3) })]),
    );
    const [first, second] = screen.getAllByTestId("plan-step");
    expect(within(first!).getByText("Needs manager approval")).toBeInTheDocument();
    expect(within(first!).getByText(/Owner: nobody yet/)).toBeInTheDocument();
    expect(within(first!).getByRole("link", { name: "Open lead to assign" })).toHaveAttribute(
      "href",
      "/leads/11",
    );
    expect(within(second!).getByText("Client 22")).toBeInTheDocument();
    expect(within(second!).getByText(/Owner: Soniya · Suggested review by/)).toBeInTheDocument();
    expect(within(second!).queryByText("Needs manager approval")).toBeNull();
    expect(within(second!).getByRole("link", { name: "Open lead and report" })).toHaveAttribute(
      "href",
      "/leads/22",
    );
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("says when only part of the leads were read", async () => {
    await show(ready([lead("11")], 450));
    expect(screen.getByRole("status")).toHaveTextContent("Partial data: 1 of 450 leads were read");
  });

  it("shows an empty state when nothing needs review", async () => {
    await show(ready([lead("11")]));
    expect(screen.getByText("Nothing needs review right now")).toBeInTheDocument();
    expect(screen.queryAllByTestId("plan-step")).toHaveLength(0);
  });
  it("shows a loading state without numbers", async () => {
    await show({ status: "loading" });
    expect(screen.getByRole("status")).toHaveTextContent("Working out the plan");
    expect(screen.queryByText("Open leads checked")).toBeNull();
  });
  it("offers a retry when the leads did not load", async () => {
    const onRetry = vi.fn();
    await show({ status: "error", onRetry });
    expect(screen.getByRole("alert")).toHaveTextContent("Nothing was changed");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("shows the first 20 recommendations until asked for all", async () => {
    const many = Array.from({ length: 23 }, (_, i) => lead(String(100 + i), { assigned_to: null }));
    await show(ready(many));
    expect(screen.getAllByTestId("plan-step")).toHaveLength(20);
    fireEvent.click(screen.getByRole("button", { name: "Show all 23" }));
    expect(screen.getAllByTestId("plan-step")).toHaveLength(23);
  });

  it("reads in Bengali when that language is chosen", async () => {
    window.localStorage.setItem("winflux.lang", "bn");
    await show(ready([lead("11", { assigned_to: null })]), false);
    expect(screen.getByRole("heading", { name: "কাজের পরিকল্পনা" })).toBeInTheDocument();
    expect(screen.getByText("ম্যানেজারের অনুমোদন দরকার")).toBeInTheDocument();
    expect(screen.getByText(/শুধু আপনাকে দেওয়া লিড/)).toBeInTheDocument();
  });
});
