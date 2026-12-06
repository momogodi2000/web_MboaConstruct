import { accountUseCases, authUseCases } from "@/application/identity/use-cases";
import { billingUseCases } from "@/application/billing/use-cases";
import { catalogUseCases } from "@/application/catalog/use-cases";
import { notificationUseCases } from "@/application/notifications/use-cases";
import { workspaceUseCases } from "@/application/workspace/use-cases";
import { type ApiClient } from "@/infrastructure/api/client";
import { HttpAccountRepository } from "@/infrastructure/repositories/account-repository";
import { HttpBillingRepository } from "@/infrastructure/repositories/billing-repository";
import { HttpCatalogRepository } from "@/infrastructure/repositories/catalog-repository";
import { HttpNotificationRepository } from "@/infrastructure/repositories/notification-repository";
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
    notifications: notificationUseCases(new HttpNotificationRepository(api)),
  };
}

export type Container = ReturnType<typeof buildContainer>;
