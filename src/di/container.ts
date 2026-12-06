import { accountUseCases, authUseCases } from "@/application/identity/use-cases";
import { orgAdminUseCases } from "@/application/admin/use-cases";
import { billingUseCases } from "@/application/billing/use-cases";
import { catalogUseCases } from "@/application/catalog/use-cases";
import { collaborationUseCases } from "@/application/collaboration/use-cases";
import { projectFinanceUseCases } from "@/application/finance/use-cases";
import { notificationUseCases } from "@/application/notifications/use-cases";
import { insightsUseCases } from "@/application/insights/use-cases";
import { operationsUseCases } from "@/application/operations/use-cases";
import { platformUseCases } from "@/application/platform/use-cases";
import { approvalUseCases } from "@/application/approvals/use-cases";
import { calendarUseCases } from "@/application/calendar/use-cases";
import { importUseCases } from "@/application/imports/use-cases";
import { reportUseCases } from "@/application/reports/use-cases";
import { searchUseCases } from "@/application/search/use-cases";
import { helpCenterUseCases, supportConsoleUseCases, supportUseCases } from "@/application/support/use-cases";
import { workspaceUseCases } from "@/application/workspace/use-cases";
import { contractUseCases } from "@/application/contracts/use-cases";
import { equipmentUseCases } from "@/application/equipment/use-cases";
import { handoverUseCases } from "@/application/handover/use-cases";
import { saasUseCases } from "@/application/saas/use-cases";
import { supplierPortalUseCases } from "@/application/supplier-portal/use-cases";
import { publicConfig } from "./config";
import { type ApiClient } from "@/infrastructure/api/client";
import { HttpAccountRepository } from "@/infrastructure/repositories/account-repository";
import { HttpBillingRepository } from "@/infrastructure/repositories/billing-repository";
import { HttpCatalogRepository } from "@/infrastructure/repositories/catalog-repository";
import { HttpCollaborationRepository } from "@/infrastructure/repositories/collaboration-repository";
import { HttpInsightsRepository } from "@/infrastructure/repositories/insights-repository";
import { HttpNotificationRepository } from "@/infrastructure/repositories/notification-repository";
import { HttpOperationsRepository } from "@/infrastructure/repositories/operations-repository";
import { HttpOrgAdminRepository } from "@/infrastructure/repositories/org-admin-repository";
import { HttpPlatformRepository } from "@/infrastructure/repositories/platform-repository";
import { HttpProjectFinanceRepository } from "@/infrastructure/repositories/project-finance-repository";
import { HttpHelpCenterRepository, HttpSupportConsoleRepository, HttpSupportRepository } from "@/infrastructure/repositories/support-repository";
import { HttpApprovalRepository, HttpCalendarRepository, HttpSearchRepository } from "@/infrastructure/repositories/work-repositories";
import { HttpImportRepository, HttpReportRepository } from "@/infrastructure/repositories/import-report-repositories";
import { HttpContractRepository, HttpEquipmentRepository } from "@/infrastructure/repositories/equipment-contract-repositories";
import { HttpHandoverRepository } from "@/infrastructure/repositories/handover-repository";
import { HttpSaasRepository } from "@/infrastructure/repositories/saas-repository";
import { HttpSupplierPortalRepository } from "@/infrastructure/repositories/supplier-portal-repository";
import { HttpRegistrationGateway } from "@/infrastructure/session/registration-gateway";
import { HttpWorkspaceRepository } from "@/infrastructure/repositories/workspace-repository";
import { BffSessionGateway } from "@/infrastructure/session/bff-session-gateway";

/** Binds every port to its HTTP implementation for one API client. */
export function buildContainer(api: ApiClient) {
  return {
    auth: authUseCases(new BffSessionGateway(), new HttpRegistrationGateway(api)),
    account: accountUseCases(new HttpAccountRepository(api)),
    workspace: workspaceUseCases(new HttpWorkspaceRepository(api)),
    catalog: catalogUseCases(new HttpCatalogRepository(api)),
    billing: billingUseCases(new HttpBillingRepository(api)),
    notifications: notificationUseCases(new HttpNotificationRepository(api, publicConfig.vapidPublicKey)),
    orgAdmin: orgAdminUseCases(new HttpOrgAdminRepository(api)),
    platform: platformUseCases(new HttpPlatformRepository(api)),
    collaboration: collaborationUseCases(new HttpCollaborationRepository(api)),
    finance: projectFinanceUseCases(new HttpProjectFinanceRepository(api)),
    operations: operationsUseCases(new HttpOperationsRepository(api)),
    insights: insightsUseCases(new HttpInsightsRepository(api)),
    helpCenter: helpCenterUseCases(new HttpHelpCenterRepository(api)),
    support: supportUseCases(new HttpSupportRepository(api)),
    supportConsole: supportConsoleUseCases(new HttpSupportConsoleRepository(api)),
    approvals: approvalUseCases(new HttpApprovalRepository(api)),
    search: searchUseCases(new HttpSearchRepository(api)),
    calendar: calendarUseCases(new HttpCalendarRepository(api)),
    imports: importUseCases(new HttpImportRepository(api)),
    reports: reportUseCases(new HttpReportRepository(api)),
    equipment: equipmentUseCases(new HttpEquipmentRepository(api)),
    contracts: contractUseCases(new HttpContractRepository(api)),
    supplierPortal: supplierPortalUseCases(new HttpSupplierPortalRepository(api)),
    handover: handoverUseCases(new HttpHandoverRepository(api)),
    saas: saasUseCases(new HttpSaasRepository(api)),
  };
}

export type Container = ReturnType<typeof buildContainer>;
