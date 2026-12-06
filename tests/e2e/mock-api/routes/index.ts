import { type Route } from "../kit.ts";
import { coreRoutes } from "./core.ts";

/** Every phase registers its endpoints here. */
export const allRoutes: Route[] = [...coreRoutes];
