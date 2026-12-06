import { type EquipmentRepository } from "@/domain/equipment/ports";

const PAGE = 20;

export function equipmentUseCases(repo: EquipmentRepository) {
  return {
    list: (organizationId: string, page: number, search = "") => repo.list(organizationId, { page, pageSize: PAGE, search: search.trim() || undefined }),
    utilization: (organizationId: string, equipmentId: string) => repo.utilization(organizationId, equipmentId),
    fuelLogs: (organizationId: string, equipmentId: string) => repo.fuelLogs(organizationId, equipmentId),
    workOrders: (organizationId: string, equipmentId: string) => repo.workOrders(organizationId, equipmentId),
  };
}
