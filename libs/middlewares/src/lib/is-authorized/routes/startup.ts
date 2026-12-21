import { IRouteRule } from "@sps/shared-utils";

/**
 * Project-level restrictions on the Singlepage permission-check exceptions.
 *
 * A matching `deny: true` rule restores permission checks for that path.
 * The constructor's `allowedRoutes` option in `apps/api/app.ts` supports
 * the same restriction. Both seams ignore additive rules. Configure public
 * access to project routes through RBAC Permission records with no roles.
 */
export const allowedRoutes: IRouteRule[] = [];
