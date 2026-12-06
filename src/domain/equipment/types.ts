/**
 * M15 Equipment, fleet and assets (proposed module; maps to M3-14, `apps/workforce` equipment).
 * Register, assignment and utilisation are in the backend contract; fuel logs and maintenance
 * work orders are planned (Wave 4) and served by the mock API in the planned shape.
 */
export type EquipmentCategory = "earthmoving" | "lifting" | "concrete" | "power" | "vehicle" | "compaction" | "tool" | "other";
export type EquipmentStatus = "available" | "assigned" | "maintenance" | "retired";

export interface Equipment {
  readonly id: string;
  readonly name: string;
  readonly assetCode: string;
  readonly category: EquipmentCategory;
  readonly status: EquipmentStatus;
  readonly isRented: boolean;
  /** Decimal strings as the API sends them (no currency in the contract). */
  readonly dailyRentalRate: string;
  readonly supplierName: string;
  readonly acquisitionDate: string | null;
  readonly acquisitionCost: string;
  readonly annualDepreciation: string;
  readonly netBookValue: string;
  readonly notes: string;
}

export interface Utilization {
  readonly windowDays: number;
  readonly assignedDays: number;
  readonly percent: number;
  readonly rentalCost: string;
}

export interface FuelLog {
  readonly id: string;
  readonly date: string;
  readonly liters: string;
  readonly cost: string;
  readonly meterReading: number | null;
  readonly projectId: string | null;
  readonly recordedByName: string;
}

export type WorkOrderKind = "PREVENTIVE" | "CORRECTIVE" | "INSPECTION";
export type WorkOrderStatus = "OPEN" | "IN_PROGRESS" | "DONE" | "CANCELLED";

export interface WorkOrder {
  readonly id: string;
  readonly number: string;
  readonly kind: WorkOrderKind;
  readonly status: WorkOrderStatus;
  readonly title: string;
  readonly dueDate: string | null;
  readonly completedAt: string | null;
  readonly cost: string | null;
}

