/**
 * Sprint 21 — import jobs (planned, not yet in docs/api/openapi.yml) and report exports and
 * schedules (in the contract: /api/v1/reports/export/ and /api/v1/scheduled-reports/).
 * Import validation is simulated: a job moves VALIDATING → VALIDATED on the next read.
 */
import { type Ctx, err, fieldErrors, newId, noContent, nowIso, ok, page, type Reply, route, type Route } from "../kit.ts";
import { type Row, type World } from "../world.ts";
import { me, membership } from "./core.ts";

const IMPORT_ROLES = ["CP", "ING", "FIN", "DOC", "AO"];
const REPORT_ROLES = ["CP", "ING", "FIN", "AO"];
const SCHEDULE_ROLES = ["CP", "FIN", "AO"];
const MAX_BYTES = 5 * 1024 * 1024;

function rows(w: World, key: string): Row[] {
  w.rows[key] ??= [];
  return w.rows[key]!;
}
const orgParam = (c: Ctx) => c.query.get("organization") ?? (typeof c.body.organization === "string" ? c.body.organization : "");
function member(c: Ctx, org: string, roles: string[]): Reply | null {
  const m = membership(c.session!, org);
  if (!m) return err(403, "NOT_ORG_MEMBER", "You are not a member of this organization.");
  if (!roles.includes(m.m.role)) return err(403, "PERMISSION_DENIED", "Your role cannot use this feature.");
  return null;
}

// ----- import templates and jobs -----

const col = (name: string, required: boolean, type = "text") => ({ name, required, type });
const TEMPLATES = [
  { kind: "TASKS", needs_project: true, columns: [col("Nom", true), col("Début", true, "date"), col("Fin", true, "date"), col("Durée (j)", false, "number"), col("Responsable", false, "email")] },
  { kind: "PERSONNEL", needs_project: false, columns: [col("Nom", true), col("Prénom", true), col("Fonction", true), col("Téléphone", false), col("E-mail", false, "email")] },
  { kind: "SUPPLIERS", needs_project: false, columns: [col("Raison sociale", true), col("NIU", false), col("Ville", true), col("Téléphone", false), col("E-mail", false, "email")] },
  { kind: "PRICE_ITEMS", needs_project: false, columns: [col("Code", true), col("Désignation", true), col("Unité", true), col("Prix unitaire", true, "decimal"), col("Région", false), col("Source", true), col("Date", true, "date")] },
  { kind: "BOQ", needs_project: true, columns: [col("N°", true), col("Désignation", true), col("Unité", true), col("Quantité", true, "decimal"), col("Prix unitaire", false, "decimal")] },
  { kind: "EQUIPMENT", needs_project: false, columns: [col("Code", true), col("Désignation", true), col("Catégorie", true), col("N° de série", false)] },
].map((t) => ({ ...t, max_bytes: MAX_BYTES, max_rows: 5000, formats: ["csv", "xlsx"] }));

interface Upload {
  name: string;
  size: number;
  text: string;
}

/** Simulated server validation: CSV rows are checked against the template's required columns. */
function validate(kind: string, file: Upload) {
  const tpl = TEMPLATES.find((t) => t.kind === kind)!;
  if (!file.name.toLowerCase().endsWith(".csv")) return { total: 12, valid: 12, issues: [] as Row[] };
  const lines = file.text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  const delim = (lines[0] ?? "").split(";").length > (lines[0] ?? "").split(",").length ? ";" : ",";
  const header = (lines[0] ?? "").split(delim).map((h) => h.trim().toLowerCase());
  const issues: Row[] = [];
  let valid = 0;
  lines.slice(1).forEach((line, i) => {
    const cells = line.split(delim);
    const missing = tpl.columns.filter((c) => c.required && !(cells[header.indexOf(c.name.toLowerCase())] ?? "").trim());
    if (missing.length) issues.push({ id: `${i}`, row: i + 2, column: missing[0]!.name, code: "required", message: `Valeur obligatoire manquante : ${missing[0]!.name}.` });
    else valid += 1;
  });
  return { total: lines.length - 1, valid, issues };
}

const publicJob = (j: Row) => {
  const { organization: _o, _pending: _p, ...rest } = j;
  return rest;
};
/** One read later, a validating job is validated and an importing job is completed. */
function advance(j: Row) {
  if (j.status === "VALIDATING") j.status = (j.rows_valid as number) > 0 ? "VALIDATED" : "FAILED";
  else if (j.status === "IMPORTING") Object.assign(j, { status: "COMPLETED", rows_imported: j.rows_valid });
  return j;
}

const imports: Route[] = [
  route("GET", "/api/v1/imports/templates/", (c) => member(c, orgParam(c), IMPORT_ROLES) ?? ok(TEMPLATES)),
  route("GET", "/api/v1/imports/", (c) => {
    const org = orgParam(c);
    return member(c, org, IMPORT_ROLES) ?? page(rows(c.session!.world, "imports").filter((j) => j.organization === org).map(publicJob), c.query);
  }),
  route("POST", "/api/v1/imports/", (c) => {
    const org = orgParam(c);
    const denied = member(c, org, IMPORT_ROLES);
    if (denied) return denied;
    const m = membership(c.session!, org)!;
    if (m.org.readOnly) return err(403, "ORGANIZATION_READ_ONLY", "The organization is read-only.");
    const kind = String(c.body.kind ?? "");
    const tpl = TEMPLATES.find((t) => t.kind === kind);
    if (!tpl) return fieldErrors({ kind: "Type d'import inconnu." });
    const file = c.body.file as Upload | undefined;
    if (!file || typeof file !== "object") return fieldErrors({ file: "Ce champ est obligatoire." });
    const ext = file.name.toLowerCase().split(".").pop() ?? "";
    if (!tpl.formats.includes(ext)) return fieldErrors({ file: "Format non pris en charge (CSV ou Excel .xlsx)." });
    if (file.size > MAX_BYTES) return fieldErrors({ file: "Fichier trop volumineux (5 Mo au maximum)." });
    if (tpl.needs_project && !c.body.project) return fieldErrors({ project: "Choisissez le projet." });
    const v = validate(kind, file);
    const p = me(c.session!);
    const job: Row = {
      id: newId("imp"),
      organization: org,
      kind,
      file_name: file.name,
      status: "VALIDATING",
      rows_total: v.total,
      rows_valid: v.valid,
      rows_invalid: v.total - v.valid,
      rows_imported: 0,
      project: typeof c.body.project === "string" ? c.body.project : null,
      created_at: nowIso(),
      created_by: { id: p.id, name: `${p.first_name} ${p.last_name}` },
      issues: v.issues.slice(0, 50).map(({ id: _id, ...i }) => i),
    };
    rows(c.session!.world, "imports").unshift(job);
    return ok(publicJob(job), 201);
  }),
  route("GET", "/api/v1/imports/{id}/", (c) => {
    const org = orgParam(c);
    const j = rows(c.session!.world, "imports").find((x) => x.id === c.params.id && x.organization === org);
    return member(c, org, IMPORT_ROLES) ?? (j ? ok(publicJob(advance(j))) : err(404, "NOT_FOUND", "Not found."));
  }),
  route("POST", "/api/v1/imports/{id}/confirm/", (c) => {
    const org = orgParam(c);
    const j = rows(c.session!.world, "imports").find((x) => x.id === c.params.id && x.organization === org);
    if (!j) return member(c, org, IMPORT_ROLES) ?? err(404, "NOT_FOUND", "Not found.");
    if (j.status !== "VALIDATED") return err(409, "INVALID_STATE", "Only a validated import can be confirmed.");
    j.status = "IMPORTING";
    return ok(publicJob(j));
  }),
  route("POST", "/api/v1/imports/{id}/cancel/", (c) => {
    const org = orgParam(c);
    const j = rows(c.session!.world, "imports").find((x) => x.id === c.params.id && x.organization === org);
    if (!j) return member(c, org, IMPORT_ROLES) ?? err(404, "NOT_FOUND", "Not found.");
    if (!["UPLOADED", "VALIDATING", "VALIDATED"].includes(j.status as string)) return err(409, "INVALID_STATE", "This import can no longer be cancelled.");
    j.status = "CANCELLED";
    return ok(publicJob(j));
  }),
];

// ----- report exports (contract) -----

const DATASETS = ["portfolio_summary", "project_expenses", "project_invoices", "project_tasks", "project_health", "project_finance", "xlsx", "csv", "pdf", "excel"];

const reports: Route[] = [
  route("POST", "/api/v1/reports/export/", (c) => {
    const org = String(c.body.organization ?? "");
    if (!org) return fieldErrors({ organization: "Ce champ est obligatoire." });
    const denied = member(c, org, REPORT_ROLES);
    if (denied) return denied;
    const reportType = String(c.body.report_type ?? "");
    if (!reportType) return fieldErrors({ report_type: "Ce champ est obligatoire." });
    const parameters = (c.body.parameters ?? {}) as Record<string, unknown>;
    const job: Row = {
      id: newId("exp"),
      organization: org,
      report_type: reportType,
      parameters,
      status: "QUEUED",
      result_storage_key: "",
      error_message: "",
      completed_at: null,
      file_size_bytes: null,
      requested_by: me(c.session!).id,
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    rows(c.session!.world, "exports").push(job);
    return ok(job, 201);
  }),
  route("GET", "/api/v1/reports/export/{id}/", (c) => {
    const j = rows(c.session!.world, "exports").find((x) => x.id === c.params.id);
    if (!j || !membership(c.session!, j.organization as string)) return err(404, "NOT_FOUND", "Not found.");
    // QUEUED → PROCESSING → COMPLETED (FAILED for an unknown dataset), one step per read.
    if (j.status === "QUEUED") j.status = "PROCESSING";
    else if (j.status === "PROCESSING") {
      const okType = DATASETS.includes(String(j.report_type).toLowerCase());
      Object.assign(j, okType ? { status: "COMPLETED", completed_at: nowIso(), file_size_bytes: 18_432, result_storage_key: `reports/${j.id}/report` } : { status: "FAILED", error_message: "Unknown dataset." });
    }
    return ok(j);
  }),
  route("GET", "/api/v1/reports/export/{id}/download/", (c) => {
    const j = rows(c.session!.world, "exports").find((x) => x.id === c.params.id);
    if (!j || !membership(c.session!, j.organization as string)) return err(404, "NOT_FOUND", "Not found.");
    if (j.status !== "COMPLETED") return err(409, "EXPORT_NOT_READY", "The export is not ready.");
    const format = String((j.parameters as Record<string, unknown>).format ?? "xlsx");
    const type = format === "csv" ? "text/csv" : format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    return { status: 200, body: `export ${j.report_type}`, headers: { "content-type": type, "content-disposition": `attachment; filename="report.${format}"` } };
  }),
];

// ----- scheduled reports (contract) -----

const seedSchedules = (w: World): Row[] => {
  w.rows.schedules ??= [
    { id: "sch-1", organization: "11111111-1111-4111-8111-111111111111", project: null, name: "Rapport mensuel de direction", frequency: "MONTHLY", language: "fr", recipient_emails: ["direction@btpsawa.cm"], is_active: true, last_sent_period: "2026-11", created_by: "u-ao", created_at: "2026-09-01T08:00:00Z", updated_at: "2026-11-01T08:00:00Z" },
    { id: "sch-2", organization: "22222222-2222-4222-8222-222222222222", project: null, name: "Weekly Wouri digest", frequency: "WEEKLY", language: "en", recipient_emails: ["board@wouri.cm"], is_active: true, last_sent_period: "2026-W48", created_by: "u-x", created_at: "2026-09-01T08:00:00Z", updated_at: "2026-11-01T08:00:00Z" },
  ];
  return w.rows.schedules;
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const mine = (c: Ctx) => {
  const orgs = me(c.session!).memberships.map((m) => m.org);
  return seedSchedules(c.session!.world).filter((s) => orgs.includes(s.organization as string));
};

const schedules: Route[] = [
  // No organization filter in the contract: every organization of the caller comes back.
  route("GET", "/api/v1/scheduled-reports/", (c) => page(mine(c), c.query)),
  route("POST", "/api/v1/scheduled-reports/", (c) => {
    const org = String(c.body.organization ?? "");
    const denied = member(c, org, SCHEDULE_ROLES);
    if (denied) return denied;
    const name = String(c.body.name ?? "").trim();
    const recipients = Array.isArray(c.body.recipient_emails) ? (c.body.recipient_emails as unknown[]).map(String) : [];
    const errors: Record<string, string> = {};
    if (!name) errors.name = "Ce champ est obligatoire.";
    if (!recipients.length || recipients.some((r) => !EMAIL.test(r))) errors.recipient_emails = "Adresses e-mail invalides.";
    if (Object.keys(errors).length) return fieldErrors(errors);
    const row: Row = { id: newId("sch"), organization: org, project: c.body.project ?? null, name, frequency: c.body.frequency ?? "MONTHLY", language: c.body.language ?? "fr", recipient_emails: recipients, is_active: c.body.is_active !== false, last_sent_period: "", created_by: me(c.session!).id, created_at: nowIso(), updated_at: nowIso() };
    seedSchedules(c.session!.world).push(row);
    return ok(row, 201);
  }),
  route("PATCH", "/api/v1/scheduled-reports/{id}/", (c) => {
    const row = mine(c).find((s) => s.id === c.params.id);
    if (!row) return err(404, "NOT_FOUND", "Not found.");
    const denied = member(c, row.organization as string, SCHEDULE_ROLES);
    if (denied) return denied;
    for (const k of ["name", "frequency", "language", "recipient_emails", "is_active", "project"]) if (k in c.body) row[k] = c.body[k];
    row.updated_at = nowIso();
    return ok(row);
  }),
  route("DELETE", "/api/v1/scheduled-reports/{id}/", (c) => {
    const all = seedSchedules(c.session!.world);
    const row = mine(c).find((s) => s.id === c.params.id);
    if (!row) return err(404, "NOT_FOUND", "Not found.");
    const denied = member(c, row.organization as string, SCHEDULE_ROLES);
    if (denied) return denied;
    all.splice(all.indexOf(row), 1);
    return noContent();
  }),
];

export const importReportRoutes: Route[] = [...imports, ...reports, ...schedules];
