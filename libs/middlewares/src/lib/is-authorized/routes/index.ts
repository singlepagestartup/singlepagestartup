import {
  createLayeredRouteMatcher,
  IRouteRule,
  RouteMatcher,
} from "@sps/shared-utils";
import { allowedRoutes as singlepageAllowedRoutes } from "./singlepage";
import { allowedRoutes as startupAllowedRoutes } from "./startup";

export type { IRouteRule };
export { allowedRoutes as singlepageAllowedRoutes } from "./singlepage";
export { allowedRoutes as startupAllowedRoutes } from "./startup";

/**
 * Only Singlepage establishes permission-check exceptions. Startup and
 * constructor rules can require permission checks on those paths.
 */
export function createAllowedRoutesMatcher(
  optionRoutes: IRouteRule[] = [],
): RouteMatcher {
  return createLayeredRouteMatcher(
    optionRoutes.filter((rule) => rule.deny === true),
    startupAllowedRoutes.filter((rule) => rule.deny === true),
    singlepageAllowedRoutes,
  );
}
