import { type ContractRepository } from "@/domain/contracts/ports";
import { type Claim, type ClaimDecision, type ClaimStatus, type ClaimType, type Contract, type ContractKind, type ContractStatus, type Obligation, type ObligationStatus } from "@/domain/contracts/types";
import { type EquipmentRepository } from "@/domain/equipment/ports";
import { type Equipment, type EquipmentCategory, type EquipmentStatus, type FuelLog, type Utilization, type WorkOrder, type WorkOrderKind, type WorkOrderStatus } from "@/domain/equipment/types";
import { type Money } from "@/domain/shared/money";
import { type Page, type PageQuery } from "@/domain/shared/page";
import { type ApiClient, call, callLoose } from "../api/client";
import { planned } from "../api/planned";
import { type components } from "../api/schema.generated";
import { arr, bool, num, numOrNull, obj, str, strOrNull, toPage } from "./mappers";

type S = components["schemas"];
type Raw = Record<string, unknown>;
type RawPage = { count: number; next?: string | null; previous?: string | null; results: Raw[] } | Raw[];
const list = (q: PageQuery) => ({ page: q.page, page_size: q.pageSize, search: q.search });
const items = (raw: unknown) => (Array.isArray(raw) ? raw : arr(obj(raw).results)).map((r) => obj(r));
const money = (amount: unknown, currency: unknown): Money | null => (amount != null && amount !== "" && currency ? { amount: str(amount), currency: str(currency) } : null);

// ----- M15 equipment: register and utilisation in the contract; fuel and work orders planned -----

export function toEquipment(e: S["Equipment"]): Equipment {
  return {
    id: e.id,
    name: e.name,
    assetCode: e.asset_code ?? "",
    category: (e.category ?? "other") as EquipmentCategory,
    status: e.status as EquipmentStatus,
    isRented: e.is_rented ?? false,
    dailyRentalRate: e.daily_rental_rate ?? "0",
    supplierName: e.supplier_name ?? "",
    acquisitionDate: e.acquisition_date ?? null,
    acquisitionCost: e.acquisition_cost ?? "0",
    annualDepreciation: e.annual_depreciation,
    netBookValue: e.net_book_value,
    notes: e.notes ?? "",
  };
}

const toFuel = (r: Raw): FuelLog => ({ id: str(r.id), date: str(r.date), liters: str(r.liters), cost: str(r.cost), meterReading: numOrNull(r.meter_reading), projectId: strOrNull(r.project), recordedByName: str(obj(r.recorded_by).name) });
const toWorkOrder = (r: Raw): WorkOrder => ({
  id: str(r.id),
  number: str(r.number),
  kind: str(r.kind) as WorkOrderKind,
  status: str(r.status, "OPEN") as WorkOrderStatus,
  title: str(r.title),
  dueDate: strOrNull(r.due_date),
  completedAt: strOrNull(r.completed_at),
  cost: strOrNull(r.cost),
});

export class HttpEquipmentRepository implements EquipmentRepository {
  constructor(private readonly api: ApiClient) {}
  async list(organizationId: string, q: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/workforce/{organization_id}/equipment/", { params: { path: { organization_id: organizationId }, query: list(q) } })), toEquipment);
  }
  /** Untyped in the contract; keys from apps/workforce `equipment_utilization` on develop. */
  async utilization(organizationId: string, equipmentId: string): Promise<Utilization> {
    const r = await callLoose(this.api.GET("/api/v1/workforce/{organization_id}/equipment/{id}/utilization/", { params: { path: { organization_id: organizationId, id: equipmentId } } }));
    return { windowDays: num(r.window_days), assignedDays: num(r.assigned_days), percent: num(r.utilization_percent), rentalCost: str(r.rental_cost_assigned_days, "0") };
  }
  async fuelLogs(organizationId: string, equipmentId: string) {
    return items(await planned(this.api, "GET /api/v1/equipment/{id}/fuel-logs/", { path: { id: equipmentId }, query: { organization: organizationId } })).map(toFuel);
  }
  async workOrders(organizationId: string, equipmentId: string) {
    return items(await planned(this.api, "GET /api/v1/equipment/{id}/work-orders/", { path: { id: equipmentId }, query: { organization: organizationId } })).map(toWorkOrder);
  }
}

// ----- M16 contracts (planned `apps/contracts`) -----

export const toContract = (r: Raw): Contract => {
  const project = obj(r.project);
  return {
    id: str(r.id),
    reference: str(r.reference),
    title: str(r.title),
    kind: str(r.kind) as ContractKind,
    counterparty: str(r.counterparty),
    projectId: strOrNull(project.id),
    projectName: strOrNull(project.name),
    value: money(r.value, r.currency),
    status: str(r.status, "DRAFT") as ContractStatus,
    startDate: strOrNull(r.start_date),
    endDate: strOrNull(r.end_date),
    allowedTransitions: arr(r.allowed_transitions).map((s) => str(s) as ContractStatus),
    version: num(r.version, 1),
  };
};

const toClaim = (r: Raw): Claim => ({
  id: str(r.id),
  contractId: str(r.contract),
  reference: str(r.reference),
  type: str(r.type) as ClaimType,
  title: str(r.title),
  status: str(r.status) as ClaimStatus,
  amountClaimed: money(r.amount_claimed, r.currency),
  daysClaimed: numOrNull(r.days_claimed),
  amountGranted: money(r.amount_granted, r.currency),
  daysGranted: numOrNull(r.days_granted),
  submittedAt: str(r.submitted_at),
  decidedByName: strOrNull(obj(r.decided_by).name),
  decisionReason: str(r.decision_reason),
  canDecide: bool(r.can_decide),
});

const toObligation = (r: Raw): Obligation => ({ id: str(r.id), contractId: str(r.contract), title: str(r.title), party: str(r.party, "US") as Obligation["party"], dueDate: strOrNull(r.due_date), status: str(r.status, "PENDING") as ObligationStatus });

export class HttpContractRepository implements ContractRepository {
  constructor(private readonly api: ApiClient) {}
  async contracts(organizationId: string, q: PageQuery & { status?: ContractStatus }): Promise<Page<Contract>> {
    return toPage((await planned(this.api, "GET /api/v1/contracts/", { query: { ...list(q), organization: organizationId, status: q.status } })) as RawPage, (r) => toContract(obj(r)));
  }
  async transition(organizationId: string, c: Contract, to: ContractStatus, note: string) {
    return toContract(obj(await planned(this.api, "POST /api/v1/contracts/{id}/transition/", { path: { id: c.id }, body: { organization: organizationId, to, note, version: c.version } })));
  }
  async claims(organizationId: string, contractId: string) {
    return items(await planned(this.api, "GET /api/v1/contracts/{id}/claims/", { path: { id: contractId }, query: { organization: organizationId } })).map(toClaim);
  }
  async decideClaim(organizationId: string, claim: Claim, d: ClaimDecision) {
    const body = { organization: organizationId, outcome: d.outcome, reason: d.reason, amount_granted: d.amountGranted || null, days_granted: d.daysGranted ? Number(d.daysGranted) : null };
    return toClaim(obj(await planned(this.api, "POST /api/v1/contracts/claims/{id}/decision/", { path: { id: claim.id }, body })));
  }
  async obligations(organizationId: string, contractId: string) {
    return items(await planned(this.api, "GET /api/v1/contracts/{id}/obligations/", { path: { id: contractId }, query: { organization: organizationId } })).map(toObligation);
  }
}
