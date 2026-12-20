import { MiddlewareHandler } from "hono";
import { createMiddleware } from "hono/factory";
import { parseRequestQuery } from "@sps/backend-utils";

export type IMiddlewareGeneric = {
  Variables: {
    parsedQuery: {
      populate: any;
      filters: any;
      orderBy: any;
      offset: any;
      limit: any;
    };
  };
};

export class Middleware {
  constructor() {}

  init(): MiddlewareHandler<any, any, {}> {
    return createMiddleware(async (c, next) => {
      // A parent API reader may already have added a trusted authorization scope.
      // A nested model app must not parse the URL again and discard that scope.
      if (c.get("parsedQuery")) return next();
      const query = c.req.query();

      const parsedQuery: {
        populate: any;
        filters: any;
        orderBy: any;
        offset: any;
        limit: any;
      } = {
        populate: undefined,
        filters: undefined,
        orderBy: undefined,
        offset: undefined,
        limit: undefined,
      };

      if (query) {
        const { populate, filters, orderBy, offset, limit } =
          parseRequestQuery(query);

        parsedQuery.populate = populate;
        parsedQuery.offset = offset;
        parsedQuery.limit = limit;

        parsedQuery.filters = filters;
        if (filters && typeof filters === "object" && !Array.isArray(filters)) {
          for (const group of ["and", "or"] as const) {
            const value = filters[group];
            if (typeof value !== "string") {
              continue;
            }
            try {
              const decoded = JSON.parse(value);
              parsedQuery.filters = {
                ...parsedQuery.filters,
                [group]: decoded,
              };
            } catch {
              // Preserve invalid values for the filter builder to reject.
            }
          }
        }

        // Parse JSON strings in orderBy
        if (orderBy) {
          const orderByObj = orderBy as { and?: string | unknown[] };
          if (typeof orderByObj.and === "string") {
            try {
              parsedQuery.orderBy = {
                and: JSON.parse(orderByObj.and),
              };
            } catch {
              parsedQuery.orderBy = orderBy;
            }
          } else {
            parsedQuery.orderBy = orderBy;
          }
        } else {
          parsedQuery.orderBy = orderBy;
        }
      }

      c.set("parsedQuery", parsedQuery);

      await next();
    });
  }
}
