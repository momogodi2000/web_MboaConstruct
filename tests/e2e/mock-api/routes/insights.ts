/**
 * Phase F endpoints: executive reporting (apps/reporting), AI insights (apps/ai_analysis), light BIM
 * (apps/bim), workforce qualifications and leave (apps/workforce) and procurement compliance
 * (apps/compliance). Payload shapes follow the backend services, including the untyped ones.
 */
import { type Ctx, err, fieldErrors, ok, page, type Reply, route, type Route, type Session } from "../kit.ts";
import { ORG_SAWA, PROJECT_A, PROJECT_B, type Row, type World } from "../world.ts";
import { feature, roleIn, rows } from "./portal.ts";

const GUESTS = new Set(["CLI", "FOU", "STR"]);
const prm = (c: Ctx, k: string): string => c.params[k] ?? "";
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const bad = (message: string): Reply => ({ status: 400, body: { errors: [{ code: "INVALID", message, field: null }] } });
const isReply = (x: unknown): x is Reply => typeof x === "object" && x !== null && "status" in x && !("p" in x);

function scoped(c: Ctx, key = "project_id"): { p: World["projects"][number]; role: string } | Reply {
  const sess = c.session!;
  const p = sess.world.projects.find((x) => x.id === prm(c, key));
  const role = p ? roleIn(sess, p.org) : null;
  if (!p || !role || (GUESTS.has(role) && p.id !== PROJECT_A)) return err(404, "NOT_FOUND", "Not found.");
  return { p, role };
}

/** Organization-scoped viewsets (`/{organization_id}/...`): members only, then the feature check. */
function orgScoped(c: Ctx, featureId: string, write = false): Reply | null {
  const org = prm(c, "organization_id");
  if (!roleIn(c.session!, org)) return err(404, "NOT_FOUND", "Not found.");
  return feature(c.session!, org, featureId, write);
}

const inOrg = (list: Row[], org: string) => list.filter((r) => r.organization === org);

// ----- seed -----

const PROJECT_ROWS: Record<string, Row> = {
  [PROJECT_A]: { id: PROJECT_A, code: "BNP-01", name: "Immeuble R+4 Bonapriso", status: "IN_PROGRESS", type: "BUILDING", completion_percent: 62.5, budget: "850000000.00", committed: "610000000.00", actual: "702500000.00", budget_variance_percent: "-4.20", cpi: "0.9400", spi: "0.8800", delayed_tasks: 3, open_nc_count: 1, open_incident_count: 1, is_late: true, is_over_budget: false, health_status: "late" },
  [PROJECT_B]: { id: PROJECT_B, code: "DBB-02", name: "Pont de la Dibamba", status: "PLANNING", type: "BRIDGE", completion_percent: 8, budget: "1200000000.00", committed: "300000000.00", actual: "120000000.00", budget_variance_percent: "1.50", cpi: "1.0200", spi: "0.9700", delayed_tasks: 0, open_nc_count: 0, open_incident_count: 0, is_late: false, is_over_budget: false, health_status: "on_track" },
};

function storeyElements(file: string): Row[] {
  const out: Row[] = [];
  const levels = ["RDC", "R+1", "R+2"];
  let n = 0;
  const el = (type: string, name: string, storey: string, min: number[], max: number[]) => {
    n += 1;
    out.push({ id: `${file}-e${n}`, ifc_guid: `2O2Fr$t4X7Zf8NOew3FL${String(n).padStart(2, "0")}`, element_type: type, element_name: name, storey, space: "", properties: {}, bounding_box: { min, max }, bim_file: file, created_at: "2026-11-20T08:00:00Z", updated_at: "2026-11-20T08:00:00Z" });
  };
  levels.forEach((s, i) => {
    const z = i * 3;
    el("IfcSlab", `Dalle ${s}`, s, [0, 0, z], [20, 12, z + 0.25]);
    for (const [x, y] of [[0, 0], [19.6, 0], [0, 11.6], [19.6, 11.6]] as const) el("IfcColumn", `Poteau ${s} ${x === 0 ? "O" : "E"}${y === 0 ? "S" : "N"}`, s, [x, y, z + 0.25], [x + 0.4, y + 0.4, z + 3]);
    el("IfcWall", `Voile ${s} sud`, s, [0.4, 0, z + 0.25], [19.6, 0.2, z + 3]);
    el("IfcWall", `Voile ${s} nord`, s, [0.4, 11.8, z + 0.25], [19.6, 12, z + 3]);
  });
  el("IfcRoof", "Toiture-terrasse", "R+2", [0, 0, 9], [20, 12, 9.3]);
  el("IfcBuildingElementProxy", "Réservation sans géométrie", "", [], []);
  return out;
}

const bimFiles = (w: World) =>
  rows(w, "bimFiles", () => [
    { id: "bf-1", filename: "BNP-01_ARC_R4.ifc", storage_key: "", file_format: "IFC", version: "C", processing_status: "COMPLETED", processing_log: "", file_size_bytes: 18_400_000, is_current: true, preview_status: "NONE", preview_image_key: "", dxf_layers: [], metadata: {}, project: PROJECT_A, organization: ORG_SAWA, uploaded_by: "u-ing", created_at: "2026-11-20T08:00:00Z", updated_at: "2026-11-20T08:00:00Z" },
    { id: "bf-2", filename: "BNP-01_FER_niveau2.dxf", storage_key: "", file_format: "DXF", version: "B", processing_status: "COMPLETED", processing_log: "", file_size_bytes: 900_000, is_current: true, preview_status: "READY", preview_image_key: "", dxf_layers: [], metadata: {}, project: PROJECT_A, organization: ORG_SAWA, uploaded_by: "u-ing", created_at: "2026-11-21T08:00:00Z", updated_at: "2026-11-21T08:00:00Z" },
    { id: "bf-3", filename: "DBB-02_OA_tablier.ifc", storage_key: "", file_format: "IFC", version: "A", processing_status: "PROCESSING", processing_log: "", file_size_bytes: 52_000_000, is_current: true, preview_status: "NONE", preview_image_key: "", dxf_layers: [], metadata: {}, project: PROJECT_B, organization: ORG_SAWA, uploaded_by: "u-ing", created_at: "2026-12-01T08:00:00Z", updated_at: "2026-12-01T08:00:00Z" },
  ]);
const bimElements = (w: World) => rows(w, "bimElements", () => storeyElements("bf-1"));

const workers = (w: World) =>
  rows(w, "workers", () =>
    (
      [
        ["w-1", "Jean", "Mballa", "Grutier"],
        ["w-2", "Paul", "Etoa", "Coffreur"],
        ["w-3", "Samuel", "Nkodo", "Chef d'équipe"],
      ] as const
    ).map(([id, first_name, last_name, job_category]) => ({ id, first_name, last_name, job_category, employee_id: "", is_active: true, organization: ORG_SAWA, created_by: "u-cp", created_at: "2026-10-01T08:00:00Z", updated_at: "2026-10-01T08:00:00Z" })),
  );

const certifications = (w: World) =>
  rows(w, "certifications", () => [
    { id: "ct-1", worker: "w-1", certification_name: "CACES grue mobile", issued_by: "APAVE Cameroun", issue_date: "2021-12-20", expiry_date: day(12), document_storage_key: "", is_valid: true, warning_sent_at: null, days_until_expiry: 12, created_at: "2026-01-01T08:00:00Z", organization: ORG_SAWA },
    { id: "ct-2", worker: "w-2", certification_name: "Travail en hauteur", issued_by: "OHSAS Douala", issue_date: "2023-11-01", expiry_date: day(-5), document_storage_key: "", is_valid: false, warning_sent_at: "2026-11-01T08:00:00Z", days_until_expiry: -5, created_at: "2026-01-01T08:00:00Z", organization: ORG_SAWA },
    { id: "ct-3", worker: "w-3", certification_name: "Sauveteur secouriste du travail", issued_by: "Croix-Rouge camerounaise", issue_date: "2026-03-01", expiry_date: day(200), document_storage_key: "", is_valid: true, warning_sent_at: null, days_until_expiry: 200, created_at: "2026-01-01T08:00:00Z", organization: ORG_SAWA },
  ]);

const leave = (w: World) =>
  rows(w, "leave", () => [
    { id: "lv-1", worker_id: "w-1", organization: ORG_SAWA, leave_type: "ANNUAL", start_date: day(10), end_date: day(20), reason: "Congé annuel", status: "PENDING", approved_by: null, approved_at: null },
    { id: "lv-2", worker_id: "w-3", organization: ORG_SAWA, leave_type: "FAMILY", start_date: day(3), end_date: day(4), reason: "Mariage", status: "PENDING", approved_by: null, approved_at: null },
    { id: "lv-3", worker_id: "w-2", organization: ORG_SAWA, leave_type: "SICK", start_date: day(-8), end_date: day(-6), reason: "", status: "APPROVED", approved_by: "u-cp", approved_at: "2026-11-28T08:00:00Z" },
  ]);

const guarantees = (w: World) =>
  rows(w, "guarantees", () => [
    { id: "gt-1", guarantee_type: "PERFORMANCE_BOND", bank_name: "Afriland First Bank", reference_number: "AFB-2026-114", amount: "42500000.00", currency: "XAF", issue_date: "2026-02-01", expiry_date: day(20), status: "ACTIVE", organization: ORG_SAWA, project: PROJECT_A, created_at: "2026-02-01T08:00:00Z", updated_at: "2026-02-01T08:00:00Z" },
    { id: "gt-2", guarantee_type: "ADVANCE_PAYMENT", bank_name: "Société Générale Cameroun", reference_number: "SGC-AV-0098", amount: "120000000.00", currency: "XAF", issue_date: "2026-09-01", expiry_date: day(150), status: "ACTIVE", organization: ORG_SAWA, project: PROJECT_B, created_at: "2026-09-01T08:00:00Z", updated_at: "2026-09-01T08:00:00Z" },
    { id: "gt-3", guarantee_type: "BID_BOND", bank_name: "Ecobank Cameroun", reference_number: "ECO-SOU-551", amount: "8500000.00", currency: "XAF", issue_date: "2025-11-01", expiry_date: day(-30), status: "RELEASED", organization: ORG_SAWA, project: PROJECT_B, created_at: "2025-11-01T08:00:00Z", updated_at: "2026-01-10T08:00:00Z" },
  ]);

const item = (id: string, description: string, is_mandatory: boolean, status: string) => ({ id, description, is_mandatory, status, evidence_notes: "", document_storage_key: "", checklist: "cl-1", created_at: "2026-11-01T08:00:00Z", updated_at: "2026-11-01T08:00:00Z" });
const checklists = (w: World) =>
  rows(w, "checklists", () => [
    {
      id: "cl-1",
      title: "Réception provisoire — lot gros œuvre",
      phase: "RECEPTION",
      checklist_type: "ARMP_REQUIREMENTS",
      status: "IN_PROGRESS",
      organization: ORG_SAWA,
      project: PROJECT_A,
      tender: null,
      items: [
        item("ci-1", "Procès-verbal de réception signé", true, "PENDING"),
        item("ci-2", "Plans de récolement remis", true, "COMPLIANT"),
        item("ci-3", "Attestation de non-redevance CNPS", true, "NON_COMPLIANT"),
        item("ci-4", "Reportage photo de fin de chantier", false, "NA"),
      ],
      created_at: "2026-11-01T08:00:00Z",
      updated_at: "2026-11-01T08:00:00Z",
    },
  ]);

export const insightsRoutes: Route[] = [
  // ----- executive reporting (M14) -----
  route("GET", "/api/v1/organizations/{org_id}/portfolio-kpis/", (c) => {
    const org = prm(c, "org_id");
    if (!roleIn(c.session!, org)) return err(404, "NOT_FOUND", "Not found.");
    const denial = feature(c.session!, org, "M14-03", false);
    if (denial) return denial;
    const projects = c.session!.world.projects.filter((p) => p.org === org).flatMap((p) => (PROJECT_ROWS[p.id] ? [PROJECT_ROWS[p.id]!] : []));
    const sum = (k: string) => projects.reduce((t, p) => t + Number(p[k]), 0).toFixed(2);
    return ok({
      total_projects: projects.length,
      active_projects: projects.filter((p) => p.status === "IN_PROGRESS").length,
      completed_projects: 0,
      on_hold_projects: 0,
      on_track_count: projects.filter((p) => p.health_status === "on_track").length,
      late_count: projects.filter((p) => p.is_late).length,
      over_budget_count: projects.filter((p) => p.is_over_budget).length,
      total_budget: sum("budget"),
      total_committed: sum("committed"),
      total_actual: sum("actual"),
      budget_utilization_percent: projects.length ? ((Number(sum("actual")) / Number(sum("budget"))) * 100).toFixed(2) : "0.00",
      projects,
    });
  }),
  route("GET", "/api/v1/projects/{project_id}/dashboard/", (c) => {
    const r = scoped(c);
    if (isReply(r)) return r;
    const denial = feature(c.session!, r.p.org, "M14-01", false);
    if (denial) return denial;
    const a = r.p.id === PROJECT_A;
    return ok({
      project: { id: r.p.id, code: r.p.code, name: r.p.name, status: r.p.status, type: "BUILDING", currency: "XAF", start_date: "2026-03-01", end_date: "2027-06-30", completion_percent: a ? 62.5 : 8 },
      evm: {},
      budget: {},
      tasks: a ? { total: 5, done: 1, in_progress: 2, todo: 2, overdue: 1 } : { total: 500, done: 125, in_progress: 125, todo: 250, overdue: 0 },
      quality_hse: { open_nc_count: a ? 1 : 0, open_incident_count: a ? 1 : 0 },
      delays: { event_count: a ? 2 : 0, total_days_lost: a ? 9 : 0 },
      risks: { total_risks: a ? 4 : 0, highest_cell: null },
      latest_health_snapshot: a ? { snapshot_date: day(-1), health_status: "at_risk", health_score: 64, budget_variance_percent: "-4.20", open_nc_count: 1, open_incident_count: 1 } : null,
    });
  }),
  route("GET", "/api/v1/projects/{project_id}/s-curve/", (c) => {
    const r = scoped(c);
    if (isReply(r)) return r;
    const denial = feature(c.session!, r.p.org, "M14-02", false);
    if (denial) return denial;
    if (r.p.id !== PROJECT_A) return ok({ source: "baseline_estimate", bac: "0.00", points: [], currency: "XAF", fx: [] });
    const pt = (date: string, pv: string, ev: string | null, ac: string | null) => ({ date, planned_value: pv, earned_value: ev, actual_cost: ac });
    return ok({
      source: "evm_snapshots",
      bac: "850000000.00",
      currency: "XAF",
      fx: [],
      points: [pt("2026-03-01", "0.00", "0.00", "0.00"), pt("2026-06-01", "212500000.00", "190000000.00", "201000000.00"), pt("2026-09-01", "467500000.00", "405000000.00", "440000000.00"), pt("2026-12-01", "650000000.00", "531250000.00", "702500000.00"), pt("2027-06-30", "850000000.00", null, null)],
    });
  }),

  // ----- AI insights (M9) -----
  route("GET", "/api/v1/ai/projects/{project_id}/anomalies/", (c) => {
    const r = scoped(c);
    if (isReply(r)) return r;
    const denial = feature(c.session!, r.p.org, "M9-01", false);
    if (denial) return denial;
    if (r.p.id !== PROJECT_A) return page([], c.query);
    const a = (id: string, anomaly_type: string, description: string, affected_amount: string | null, severity: string, is_resolved: boolean, created_at: string) => ({ id, anomaly_key: id, anomaly_type, description, affected_amount, severity, is_resolved, resolved_at: null, project: PROJECT_A, organization: ORG_SAWA, budget_line: null, created_at, updated_at: created_at });
    return page(
      [
        a("an-1", "COST_OVERRUN", "Béton prêt à l'emploi : réalisé supérieur de 22 % au prévu sur le lot gros œuvre.", "18500000.00", "HIGH", false, "2026-12-02T06:00:00Z"),
        a("an-2", "DUPLICATE_EXPENSE", "Deux dépenses de carburant identiques le même jour.", "185000.00", "MEDIUM", true, "2026-11-18T06:00:00Z"),
      ],
      c.query,
    );
  }),
  route("GET", "/api/v1/ai/projects/{project_id}/delay-risk/", (c) => {
    const r = scoped(c);
    if (isReply(r)) return r;
    return feature(c.session!, r.p.org, "M9-03", false) ?? page([{ id: "dr-1", analysis_date: day(-1), risk_score: "0.6200", estimated_delay_days: 18, risk_factors: [], recommended_actions: [], similar_projects_summary: {}, project: r.p.id, organization: r.p.org, created_at: "", updated_at: "" }], c.query);
  }),

  // ----- light BIM (M10-01 / M10-02) -----
  route("GET", "/api/v1/bim/files/", (c) => {
    const sess = c.session!;
    const orgs = sess.world.orgs.filter((o) => roleIn(sess, o.id)).map((o) => o.id);
    const visible = bimFiles(sess.world).filter((f) => orgs.includes(String(f.organization)) && !feature(sess, String(f.organization), "M10-01", false));
    return page(visible, c.query);
  }),
  route("GET", "/api/v1/bim/files/{file_id}/elements/", (c) => {
    const sess = c.session!;
    const f = bimFiles(sess.world).find((x) => x.id === prm(c, "file_id") && roleIn(sess, String(x.organization)));
    if (!f) return err(404, "NOT_FOUND", "Not found.");
    const denial = feature(sess, String(f.organization), "M10-01", false);
    if (denial) return denial;
    return page(bimElements(sess.world).filter((e) => e.bim_file === f.id), c.query);
  }),

  // ----- workforce (M12-01 register, M12-05 qualifications, M12-06 leave) -----
  route("GET", "/api/v1/workforce/{organization_id}/workers/", (c) => orgScoped(c, "M12-01") ?? page(inOrg(workers(c.session!.world), prm(c, "organization_id")), c.query)),
  route("GET", "/api/v1/workforce/{organization_id}/worker-certifications/", (c) => {
    const denial = orgScoped(c, "M12-05");
    if (denial) return denial;
    const valid = c.query.get("is_valid");
    const list = inOrg(certifications(c.session!.world), prm(c, "organization_id")).filter((x) => valid === null || String(x.is_valid) === valid);
    return page(
      list.sort((a, b) => String(a.expiry_date).localeCompare(String(b.expiry_date))),
      c.query,
    );
  }),
  route("GET", "/api/v1/workforce/{organization_id}/leave-requests/", (c) => orgScoped(c, "M12-06") ?? page(inOrg(leave(c.session!.world), prm(c, "organization_id")), c.query)),
  ...(["approve", "reject"] as const).map((action) =>
    route("POST", `/api/v1/workforce/{organization_id}/leave-requests/{id}/${action}/`, (c) => {
      const denial = orgScoped(c, "M12-06", true);
      if (denial) return denial;
      const l = inOrg(leave(c.session!.world), prm(c, "organization_id")).find((x) => x.id === prm(c, "id"));
      if (!l) return err(404, "NOT_FOUND", "Not found.");
      if (l.status !== "PENDING") return bad(`Leave request is already ${String(l.status)}.`);
      const reason = typeof c.body.reason === "string" ? c.body.reason : "";
      Object.assign(l, { status: action === "approve" ? "APPROVED" : "REJECTED", approved_by: meId(c.session!), approved_at: new Date().toISOString(), reason: action === "reject" && reason ? `${String(l.reason)}\n[Rejected: ${reason}]`.trim() : l.reason });
      return ok({ status: action === "approve" ? "approved" : "rejected" });
    }),
  ),

  // ----- procurement compliance (M13-02 checklists, M13-06 guarantees) -----
  route("GET", "/api/v1/compliance/{organization_id}/guarantees/", (c) => {
    const denial = orgScoped(c, "M13-06");
    if (denial) return denial;
    return page(
      inOrg(guarantees(c.session!.world), prm(c, "organization_id")).sort((a, b) => String(a.expiry_date).localeCompare(String(b.expiry_date))),
      c.query,
    );
  }),
  route("GET", "/api/v1/compliance/{organization_id}/checklists/", (c) => orgScoped(c, "M13-02") ?? page(inOrg(checklists(c.session!.world), prm(c, "organization_id")), c.query)),
  route("POST", "/api/v1/compliance/{organization_id}/checklists/{id}/items/{item_id}/set-status/", (c) => {
    const denial = orgScoped(c, "M13-02", true);
    if (denial) return denial;
    const cl = inOrg(checklists(c.session!.world), prm(c, "organization_id")).find((x) => x.id === prm(c, "id"));
    const it = (cl?.items as Row[] | undefined)?.find((x) => x.id === prm(c, "item_id"));
    if (!cl || !it) return err(404, "NOT_FOUND", "Not found.");
    const status = typeof c.body.status === "string" ? c.body.status : "";
    if (!["PENDING", "COMPLIANT", "NON_COMPLIANT", "NA"].includes(status)) return fieldErrors({ status: "Invalid checklist item status." });
    Object.assign(it, { status, evidence_notes: c.body.evidence_notes ?? "", updated_at: new Date().toISOString() });
    const open = (cl.items as Row[]).some((x) => x.is_mandatory && (x.status === "PENDING" || x.status === "NON_COMPLIANT"));
    cl.status = open ? "IN_PROGRESS" : "COMPLETED";
    // The contract documents "No response body"; the API answers the item plus checklist_status (gap).
    return ok({ ...it, checklist_status: cl.status });
  }),
];

const meId = (sess: Session) => sess.world.people.find((p) => p.email === sess.email)?.id ?? null;
