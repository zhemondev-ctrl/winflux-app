import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CsvImport } from "@/components/leads/csv-import";
const mocks = vi.hoisted(() => ({ create: vi.fn(), assign: vi.fn() }));
vi.mock("@/lib/leads.functions", () => ({ createLead: mocks.create, assignLead: mocks.assign }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));
afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
});
async function open(csv: string) {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <CsvImport
        members={[
          { user_id: "a", display_name: "Agent A", role: "agent", active: true },
          { user_id: "b", display_name: "Agent B", role: "agent", active: true },
        ]}
      />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText("Import CSV"));
  fireEvent.change(screen.getByLabelText(/CSV file/), {
    target: { files: [{ size: csv.length, text: async () => csv }] },
  });
  await screen.findByText(/remaining/);
  fireEvent.click(screen.getByLabelText("Agent A"));
  fireEvent.click(screen.getByLabelText("Agent B"));
}
it("does not save until confirmed, then distributes new leads", async () => {
  mocks.create
    .mockResolvedValueOnce({ ok: true, id: "one" })
    .mockResolvedValueOnce({ ok: true, id: "two" });
  mocks.assign.mockResolvedValue({ ok: true });
  await open("name,phone\nOne,01711000001\nTwo,01711000002");
  expect(mocks.create).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Confirm import of 2 leads"));
  await screen.findByText("Assigned to Agent B");
  expect(mocks.assign.mock.calls.map((c) => c[0].data)).toEqual([
    { leadId: "one", assigneeId: "a" },
    { leadId: "two", assigneeId: "b" },
  ]);
});
it("retries a failed assignment without recreating the saved lead", async () => {
  mocks.create.mockResolvedValue({ ok: true, id: "one" });
  mocks.assign
    .mockResolvedValueOnce({ ok: false, code: "failed" })
    .mockResolvedValueOnce({ ok: true });
  await open("name,phone\nOne,01711000001");
  fireEvent.click(screen.getByText("Confirm import of 1 leads"));
  await screen.findByText(/Created; assignment failed/);
  fireEvent.click(screen.getByText("Continue remaining rows"));
  await screen.findByText("Assigned to Agent A");
  expect(mocks.create).toHaveBeenCalledTimes(1);
  expect(mocks.assign).toHaveBeenCalledTimes(2);
});
it("skips an existing duplicate without changing its owner", async () => {
  mocks.create.mockResolvedValue({ ok: false, code: "duplicate_lead" });
  await open("name,phone\nOne,01711000001");
  fireEvent.click(screen.getByText("Confirm import of 1 leads"));
  await waitFor(() =>
    expect(screen.getByText(/already exists in your workspace/)).toBeInTheDocument(),
  );
  expect(mocks.assign).not.toHaveBeenCalled();
});
