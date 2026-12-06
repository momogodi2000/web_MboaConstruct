import { type Route } from "../kit.ts";
import { adminRoutes } from "./admin.ts";
import { coreRoutes } from "./core.ts";
import { platformRoutes } from "./platform.ts";

/** Every phase registers its endpoints here. */
export const allRoutes: Route[] = [...coreRoutes, ...adminRoutes, ...platformRoutes];
