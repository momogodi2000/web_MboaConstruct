import { describe, expect, it } from "vitest";
import { canDecideLeave, checklistProgress, curveGeometry, curveIndices, expiryState, isItemStatus, sceneBounds, storeys, validateRejection } from "@/domain/insights/rules";
import { type BimElement, type ComplianceChecklist, type LeaveRequest, type SCurvePoint } from "@/domain/insights/types";

const el = (storey: string, min: number[] | null, max: number[] = []): BimElement =>
  ({ id: storey + String(min), guid: "g", type: "IfcWall", name: "", storey, box: min ? { min, max } : null }) as unknown as BimElement;

describe("insights rules", () => {
  it("expiry follow-up: expired, within 30 days, valid, none", () => {
    expect(expiryState(null, "2026-12-06")).toBe("none");
    expect(expiryState("2026-12-05", "2026-12-06")).toBe("expired");
    expect(expiryState("2026-12-06", "2026-12-06")).toBe("soon");
    expect(expiryState("2027-01-05", "2026-12-06")).toBe("soon");
    expect(expiryState("2027-01-06", "2026-12-06")).toBe("valid");
    expect(expiryState("2026-12-20", "2026-12-06", 7)).toBe("valid");
  });

  it("checklist progress counts mandatory items only; non-compliant ones block", () => {
    const c = {
      items: [
        { status: "COMPLIANT", mandatory: true },
        { status: "NA", mandatory: true },
        { status: "NON_COMPLIANT", mandatory: true },
        { status: "PENDING", mandatory: true },
        { status: "PENDING", mandatory: false },
      ],
    } as unknown as ComplianceChecklist;
    expect(checklistProgress(c)).toEqual({ done: 2, total: 4, blocking: 1 });
    expect(isItemStatus("NA")).toBe(true);
    expect(isItemStatus("DONE")).toBe(false);
  });

  it("S-curve indices at the last measured point and chart geometry", () => {
    const pts: SCurvePoint[] = [
      { date: "2026-01-01", planned: 0, earned: 0, actual: 0 },
      { date: "2026-07-01", planned: 100, earned: 80, actual: 125 },
      { date: "2027-01-01", planned: 200, earned: null, actual: null },
    ];
    expect(curveIndices(pts)).toEqual({ spi: 0.8, cpi: 0.64 });
    expect(curveIndices([])).toEqual({ spi: null, cpi: null });
    expect(curveIndices([{ date: "2026-01-01", planned: 0, earned: 0, actual: 0 }])).toEqual({ spi: null, cpi: null });
    const g = curveGeometry(pts, 100, 50);
    expect(g.max).toBe(200);
    expect(g.planned.split(" ")).toHaveLength(3);
    expect(g.earned.split(" ")).toHaveLength(2);
    expect(g.planned.startsWith("0,50")).toBe(true);
    expect(g.planned.endsWith("100,0")).toBe(true);
    expect(curveGeometry([{ date: "2026-01-01", planned: 0, earned: null, actual: null }], 10, 10)).toMatchObject({ max: 1, earned: "" });
  });

  it("storeys in model order and scene bounds for camera framing", () => {
    const els = [el("RDC", [0, 0, 0], [10, 4, 3]), el("R+1", [0, 0, 3], [10, 6, 6]), el("RDC", null), el("", [-2, 0, 0], [0, 1, 1])];
    expect(storeys(els)).toEqual(["RDC", "R+1"]);
    expect(sceneBounds(els)).toEqual({ min: [-2, 0, 0], max: [10, 6, 6], center: [4, 3, 3], size: 12 });
    expect(sceneBounds([el("RDC", null)])).toBeNull();
    expect(sceneBounds([el("RDC", [1, 1, 1], [1, 1, 1])])?.size).toBe(1);
  });

  it("only pending leave is decided; a refusal states its reason", () => {
    expect(canDecideLeave({ status: "PENDING" } as LeaveRequest)).toBe(true);
    expect(canDecideLeave({ status: "APPROVED" } as LeaveRequest)).toBe(false);
    expect(validateRejection(" ")[0]?.field).toBe("reason");
    expect(validateRejection("Pic d'activité")).toEqual([]);
  });
});
