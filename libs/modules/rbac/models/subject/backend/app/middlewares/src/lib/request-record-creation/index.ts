import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import {
  isAdministrativeRoute,
  isRecordCreationRoute,
  withRecordCreationScope,
} from "@sps/shared-backend-api";
import { RBAC_PRIVILEGED_CONTEXT_KEY } from "@sps/shared-utils";
import { Middleware as RequestAuthenticatedAdmin } from "../request-authenticated-admin";

export class Middleware {
  init(options: Parameters<RequestAuthenticatedAdmin["init"]>[0]) {
    const admin = new RequestAuthenticatedAdmin().init(options);
    return createMiddleware(async (c, next) => {
      if (c.req.method !== "POST") return next();
      const values = c.req.queries("publicRead");
      if (!values) return next();
      const route = c.req.path.replace(/\/$/, "");
      if (
        !isRecordCreationRoute(route) ||
        values.length !== 1 ||
        !["true", "false"].includes(values[0])
      ) {
        throw new HTTPException(400, {
          message:
            "Validation error. Expected a boolean publicRead on record creation",
        });
      }
      if (values[0] === "true" && isAdministrativeRoute(route, "GET")) {
        throw new HTTPException(400, {
          message:
            "Validation error. Administrative records require a role to read",
        });
      }
      const create = () =>
        withRecordCreationScope(route, values[0] === "true", next);
      if (c.get(RBAC_PRIVILEGED_CONTEXT_KEY)) return create();
      return admin(c, create);
    });
  }
}
