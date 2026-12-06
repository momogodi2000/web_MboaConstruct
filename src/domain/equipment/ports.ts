import { type Page, type PageQuery } from "../shared/page";
import { type Equipment, type FuelLog, type Utilization, type WorkOrder } from "./types";

/**
 * M15 on the web is read-only: M3-14 (which M15-01/04/15 map to) is `read` on the web in the
 * feature catalog, so registering, assigning, fuel entry and work-order changes stay on desktop.
 */
export interface EquipmentRepository {
  list(organizationId: string, query: PageQuery): Promise<Page<Equipment>>;
  utilization(organizationId: string, equipmentId: string): Promise<Utilization>;
  fuelLogs(organizationId: string, equipmentId: string): Promise<FuelLog[]>;
  workOrders(organizationId: string, equipmentId: string): Promise<WorkOrder[]>;
}
