import { type Route } from "../kit.ts";
import { adminRoutes } from "./admin.ts";
import { coreRoutes } from "./core.ts";
import { equipmentContractRoutes } from "./equipment-contracts.ts";
import { handoverSupplierRoutes } from "./handover-supplier.ts";
import { importReportRoutes } from "./imports-reports.ts";
import { saasRoutes } from "./saas.ts";
import { insightsRoutes } from "./insights.ts";
import { operationsRoutes } from "./operations.ts";
import { platformRoutes } from "./platform.ts";
import { portalRoutes } from "./portal.ts";
import { supportRoutes } from "./support.ts";
import { workRoutes } from "./work.ts";

/** Every phase registers its endpoints here. */
export const allRoutes: Route[] = [...coreRoutes, ...adminRoutes, ...platformRoutes, ...portalRoutes, ...operationsRoutes, ...insightsRoutes, ...supportRoutes, ...workRoutes, ...importReportRoutes, ...equipmentContractRoutes, ...handoverSupplierRoutes, ...saasRoutes];
