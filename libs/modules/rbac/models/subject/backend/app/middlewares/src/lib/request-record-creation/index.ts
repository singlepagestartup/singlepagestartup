import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import {
  isRecordCreationRoute,
  withRecordCreationScope,
} from "@sps/shared-backend-api";
import { RBAC_PRIVILEGED_CONTEXT_KEY } from "@sps/shared-utils";
import { Middleware as RequestAuthenticatedAdmin } from "../request-authenticated-admin";

interface IOptions {
  authenticationMe: Parameters<
    RequestAuthenticatedAdmin["init"]
  >[0]["authenticationMe"];
  hasRootPermission: (subjectId: string) => Promise<boolean>;
}

export class Middleware {
  init(options: IOptions) {
    const authorize = new RequestAuthenticatedAdmin().init({
      authenticationMe: options.authenticationMe,
      isAdmin: options.hasRootPermission,
    });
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
      const create = () =>
        withRecordCreationScope(route, values[0] === "true", next);
      if (c.get(RBAC_PRIVILEGED_CONTEXT_KEY)) return create();
      return authorize(c, create);
    });
  }
}
