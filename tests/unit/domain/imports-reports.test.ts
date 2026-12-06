import { describe, expect, it } from "vitest";
import { canCancel, canConfirm, extensionOf, formulaRisk, isTerminal, parseCsv, previewCsv, progress, templateCsv, validateFile } from "@/domain/imports/rules";
import { type ImportJob, type ImportTemplate } from "@/domain/imports/types";
import { exportFileName, humanSize, isFinished, parseRecipients, pollDelay, validateSchedule } from "@/domain/reports/rules";
import { type ExportJob } from "@/domain/reports/types";

const tpl: ImportTemplate = {
  kind: "TASKS",
  columns: [
    { name: "Nom", required: true, type: "text" },
    { name: "Début", required: true, type: "date" },
    { name: "Durée (j)", required: false, type: "number" },
  ],
  maxBytes: 1000,
  maxRows: 10,
  formats: ["csv", "xlsx"],
  needsProject: true,
};

const job = (over: Partial<ImportJob>): ImportJob => ({
  id: "j",
  kind: "TASKS",
  fileName: "f.csv",
  status: "VALIDATED",
  rowsTotal: 4,
  rowsValid: 3,
  rowsInvalid: 1,
  rowsImported: 0,
  projectId: null,
  createdAt: "",
  createdByName: "",
  issues: [],
  ...over,
});

describe("import rules", () => {
  it("checks format, emptiness and size before upload", () => {
    expect(extensionOf("Tâches.Final.CSV")).toBe("csv");
    expect(extensionOf("sans-extension")).toBe("");
    expect(validateFile({ name: "a.csv", size: 10 }, tpl)).toEqual([]);
    expect(validateFile({ name: "a.xls", size: 10 }, tpl)[0]?.code).toBe("format");
    expect(validateFile({ name: "a.xlsx", size: 0 }, tpl)[0]?.code).toBe("empty");
    expect(validateFile({ name: "a.csv", size: 1001 }, tpl)[0]?.code).toBe("too_large");
  });

  it("flags cells a spreadsheet would run as formulas, not negative numbers", () => {
    for (const cell of ["=1+1", "+33", "-cmd", "@SUM(A1)", "\tx", "\rx"]) expect(formulaRisk(cell), cell).toBe(true);
    for (const cell of ["", "texte", "-12", "-3,5", "a=b"]) expect(formulaRisk(cell), cell).toBe(false);
  });

  it("parses quoted CSV with a semicolon separator and previews it against the template", () => {
    expect(parseCsv('a,"b,c","d ""e"""\n1,2,3\n', ",", 10)).toEqual([
      ["a", "b,c", 'd "e"'],
      ["1", "2", "3"],
    ]);
    expect(parseCsv('x;"ligne\nsuite"\r\ny;z', ";", 10)).toEqual([
      ["x", "ligne\nsuite"],
      ["y", "z"],
    ]);
    expect(parseCsv("a\nb\nc\nd", ",", 2)).toHaveLength(2);
    const p = previewCsv("\uFEFFNom;Durée (j);Remarque\nCoffrage;3;=HYPERLINK(\"x\")\n;;\nFerraillage;-2;ok\n", tpl);
    expect(p.delimiter).toBe(";");
    expect(p.header).toEqual(["Nom", "Durée (j)", "Remarque"]);
    expect(p.rows).toHaveLength(2);
    expect(p.missingColumns).toEqual(["Début"]);
    expect(p.unknownColumns).toEqual(["Remarque"]);
    expect(p.risky).toEqual([{ row: 2, column: 3 }]);
    expect(previewCsv("Nom,Début\nA,2026-01-01", tpl).delimiter).toBe(",");
    expect(previewCsv("Nom\tDébut\nA\t2026-01-01", tpl).delimiter).toBe("\t");
  });

  it("drives confirmation, cancellation and progress from the job status", () => {
    expect(canConfirm(job({}))).toBe(true);
    expect(canConfirm(job({ rowsValid: 0 }))).toBe(false);
    expect(canConfirm(job({ status: "VALIDATING" }))).toBe(false);
    expect(canCancel(job({ status: "VALIDATING" }))).toBe(true);
    expect(canCancel(job({ status: "IMPORTING" }))).toBe(false);
    expect(isTerminal(job({ status: "COMPLETED" }))).toBe(true);
    expect(isTerminal(job({}))).toBe(false);
    expect(progress(job({ status: "IMPORTING", rowsImported: 1 }))).toBe(33);
    expect(progress(job({ status: "IMPORTING", rowsImported: 3 }))).toBe(99);
    expect(progress(job({ status: "COMPLETED" }))).toBe(100);
    expect(progress(job({ status: "VALIDATING" }))).toBe(0);
    expect(progress(job({}))).toBe(100);
  });

  it("builds a CSV template with a BOM and the French Excel separator", () => {
    expect(templateCsv({ ...tpl, columns: [...tpl.columns, { name: 'Note; "libre"', required: false, type: "text" }] })).toBe('\uFEFFNom;Début;Durée (j);"Note; ""libre"""\r\n');
  });
});

const exp = (over: Partial<ExportJob>): ExportJob => ({ id: "e", reportType: "project_tasks", format: "csv", projectId: null, status: "QUEUED", errorMessage: "", createdAt: "2026-12-06T10:00:00Z", completedAt: null, fileSizeBytes: null, ...over });

describe("report rules", () => {
  it("parses and validates recipients and names", () => {
    expect(parseRecipients(" A@x.cm; b@y.cm,\na@x.cm  ")).toEqual(["a@x.cm", "b@y.cm"]);
    const base = { name: "Mensuel", projectId: null, frequency: "MONTHLY" as const, language: "fr" as const, recipients: ["a@x.cm"], isActive: true };
    expect(validateSchedule(base)).toEqual([]);
    expect(validateSchedule({ ...base, name: " " }).map((e) => e.field)).toEqual(["name"]);
    expect(validateSchedule({ ...base, name: "x".repeat(201) })[0]?.code).toBe("max_length");
    expect(validateSchedule({ ...base, recipients: [] })[0]?.code).toBe("required");
    expect(validateSchedule({ ...base, recipients: ["pas-une-adresse"] })[0]?.code).toBe("invalid");
    expect(validateSchedule({ ...base, recipients: Array.from({ length: 21 }, (_, i) => `u${i}@x.cm`) })[0]?.code).toBe("too_many");
  });

  it("polls quickly, then slowly, and stops when finished", () => {
    expect(pollDelay(exp({}), 0)).toBe(1000);
    expect(pollDelay(exp({ status: "PROCESSING" }), 7)).toBe(5000);
    expect(pollDelay(exp({ status: "COMPLETED" }), 0)).toBe(false);
    expect(isFinished(exp({ status: "FAILED" }))).toBe(true);
  });

  it("names the downloaded file and formats its size", () => {
    expect(exportFileName(exp({}))).toBe("constructease-project_tasks-2026-12-06.csv");
    expect(exportFileName(exp({ format: null, reportType: "pdf" }))).toBe("constructease-pdf-2026-12-06.pdf");
    expect(exportFileName(exp({ format: null }))).toMatch(/\.xlsx$/);
    expect(humanSize(null, "fr")).toBe("—");
    expect(humanSize(512, "en")).toBe("512 B");
    expect(humanSize(18_432, "fr")).toBe("18 Ko");
    expect(humanSize(1_572_864, "en")).toBe("1.5 MB");
  });
});
