// Filters for the page that lists every after-call report. Pure rules, shared by the page and its query.
import { isResult, type Result } from "@/lib/call-report";
import { isUuid } from "@/lib/leads";

export const REPORT_PERIODS = ["today", "7", "30", "all"] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];
export const REPORT_PERIOD_LABELS: Record<ReportPeriod, string> = {
  today: "Today",
  "7": "Last 7 days",
  "30": "Last 30 days",
  all: "All time",
};
export const REPORT_LIMIT = 300;

export type ReportFilters = {
  period: ReportPeriod;
  agent: string;
  result: Result | "";
  oldestFirst: boolean;
};

// Unknown or tampered address values fall back to the defaults: last 7 days, everyone, newest first.
export function reportFilters(raw: {
  period?: string;
  agent?: string;
  result?: string;
  sort?: string;
}): ReportFilters {
  const period = REPORT_PERIODS.find((value) => value === raw.period) ?? "7";
  return {
    period,
    agent: raw.agent && isUuid(raw.agent) ? raw.agent : "",
    result: raw.result && isResult(raw.result) ? raw.result : "",
    oldestFirst: raw.sort === "oldest",
  };
}

// The earliest moment a report may have to be listed; null means no limit.
export function periodStart(period: ReportPeriod, now: Date): Date | null {
  if (period === "all") return null;
  if (period === "today") return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return new Date(now.getTime() - Number(period) * 24 * 3_600_000);
}

// Whether a report matches the text typed in the search box (client name, phone or note).
export function reportMatches(
  report: { summary: string; lead: { full_name: string; phone_e164: string } | null },
  text: string,
): boolean {
  const needle = text.trim().toLowerCase();
  if (!needle) return true;
  return [report.summary, report.lead?.full_name ?? "", report.lead?.phone_e164 ?? ""].some(
    (value) => value.toLowerCase().includes(needle),
  );
}
