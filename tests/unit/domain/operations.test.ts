import { describe, expect, it } from "vitest";
import {
  budgetAlert,
  canResolveNc,
  canReview,
  consumedPercent,
  isOpenNc,
  nextTaskStatuses,
  reportActions,
  validateCircuit,
  validateDailyReport,
  validateIncident,
  validateNc,
  validateTask,
} from "@/domain/operations/rules";
import { type ApprovalStep, type ApprovalWorkflow, type DailyReport, type NonConformity, type ProjectTask } from "@/domain/operations/types";

const fields = (e: { field: string | null }[]) => e.map((x) => x.field);
const task = (status: ProjectTask["status"]) => ({ status }) as ProjectTask;

describe("operations rules", () => {
  it("offers forward task moves only", () => {
    expect(nextTaskStatuses(task("todo"))).toEqual(["in_progress"]);
    expect(nextTaskStatuses(task("in_progress"))).toEqual(["review", "done"]);
    expect(nextTaskStatuses(task("review"))).toEqual(["in_progress", "done"]);
    expect(nextTaskStatuses(task("done"))).toEqual([]);
    expect(nextTaskStatuses(task("cancelled"))).toEqual([]);
  });

  it("validates tasks", () => {
    const ok = { name: "Coffrage", priority: "medium" as const, plannedStart: "2026-12-01", plannedEnd: "2026-12-05", assigneeId: "" };
    expect(validateTask(ok)).toEqual([]);
    expect(validateTask({ ...ok, plannedStart: "", plannedEnd: "" })).toEqual([]);
    expect(fields(validateTask({ ...ok, name: " " }))).toEqual(["name"]);
    expect(fields(validateTask({ ...ok, name: "x".repeat(256) }))).toEqual(["name"]);
    expect(fields(validateTask({ ...ok, plannedStart: "01/12", plannedEnd: "x" }))).toEqual(["planned_start", "planned_end"]);
    expect(validateTask({ ...ok, plannedEnd: "2026-11-30" })[0]?.message).toBe("end_before_start");
  });

  it("daily report transitions and validation", () => {
    expect(reportActions({ status: "DRAFT" } as DailyReport)).toEqual({ submit: true, review: false });
    expect(reportActions({ status: "REJECTED" } as DailyReport).submit).toBe(true);
    expect(reportActions({ status: "SUBMITTED" } as DailyReport)).toEqual({ submit: false, review: true });
    expect(reportActions({ status: "APPROVED" } as DailyReport)).toEqual({ submit: false, review: false });
    const ok = { date: "2026-12-05", weather: "CLEAR" as const, worksSummary: "Coulage", problems: "" };
    expect(validateDailyReport(ok, "2026-12-06")).toEqual([]);
    expect(validateDailyReport(ok, "2026-12-04")[0]?.message).toBe("future_date");
    expect(fields(validateDailyReport({ ...ok, date: "", worksSummary: " " }, "2026-12-06"))).toEqual(["report_date", "works_summary"]);
  });

  it("incident and non-conformity validation", () => {
    const inc = { date: "2026-12-05", type: "accident" as const, severity: "HIGH" as const, description: "Chute", immediateActions: "" };
    expect(validateIncident(inc, "2026-12-06")).toEqual([]);
    expect(validateIncident(inc, "2026-12-01")[0]?.message).toBe("future_date");
    expect(fields(validateIncident({ ...inc, date: "?", description: "" }, "2026-12-06"))).toEqual(["incident_date", "description"]);
    expect(validateNc({ title: "T", description: "D", severity: "MINOR", location: "" })).toEqual([]);
    expect(fields(validateNc({ title: "", description: " ", severity: "MINOR", location: "" }))).toEqual(["title", "description"]);
  });

  it("a non-conformity is resolved only when every corrective action is done", () => {
    const nc = (status: NonConformity["status"], actions: string[]) => ({ status, actions: actions.map((s, i) => ({ id: String(i), description: "", status: s, dueDate: null })) }) as unknown as NonConformity;
    expect(canResolveNc(nc("open", []))).toBe(true);
    expect(canResolveNc(nc("in_progress", ["COMPLETED", "VERIFIED"]))).toBe(true);
    expect(canResolveNc(nc("in_progress", ["COMPLETED", "PENDING"]))).toBe(false);
    expect(canResolveNc(nc("resolved", []))).toBe(false);
    expect(isOpenNc(nc("open", []))).toBe(true);
    expect(isOpenNc(nc("closed", []))).toBe(false);
  });

  it("circuit steps are decided by their own approver while the circuit is active", () => {
    const step = { id: "s", number: 1, approverId: "u-doc", status: "PENDING" } as ApprovalStep;
    const wf = { status: "ACTIVE", steps: [step] } as unknown as ApprovalWorkflow;
    expect(canReview(wf, step, "u-doc")).toBe(true);
    expect(canReview(wf, step, "u-cp")).toBe(false);
    expect(canReview({ ...wf, status: "CANCELLED" }, step, "u-doc")).toBe(false);
    expect(canReview(wf, { ...step, status: "APPROVED" }, "u-doc")).toBe(false);
    expect(validateCircuit(["a", "b"])).toEqual([]);
    expect(validateCircuit(["", ""])[0]?.field).toBe("steps");
    expect(validateCircuit(["a", "a"])[0]?.message).toBe("duplicate_approver");
  });

  it("budget consumption and M3-17 alert thresholds", () => {
    expect(consumedPercent("850000000.00", "702500000.00")).toBe(82.6);
    expect(consumedPercent("0.00", "10")).toBeNull();
    expect(consumedPercent("abc", "10")).toBeNull();
    expect(budgetAlert(null)).toBe("none");
    expect(budgetAlert(79.9)).toBe("none");
    expect(budgetAlert(80)).toBe("80");
    expect(budgetAlert(95)).toBe("90");
    expect(budgetAlert(100)).toBe("100");
  });
});
