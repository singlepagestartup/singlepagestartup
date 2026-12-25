import { type Context, type Next } from "hono";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import {
  consistencyContext,
  isRecordCreationRoute,
} from "@sps/shared-backend-api";
import { RBAC_PUBLIC_CONTEXT_KEY, UUID_VALUE_REGEX } from "@sps/shared-utils";

type Authorize = (
  c: Context,
  next: Next,
  permissionPath?: string,
) => Promise<void>;

/** The deleted records permission is a key for authorization, never a GET endpoint. */
export class Middleware {
  init(authorize: Authorize) {
    return createMiddleware(async (c, next) => {
      const path = c.req.path.toLowerCase().replace(/\/$/, "");
      const before = path.slice(0, path.lastIndexOf("/"));
      const last = path.slice(before.length + 1);
      const candidates = c.req.url.includes("?")
        ? Array.from(new URL(c.req.url).searchParams).filter(([name]) =>
            /(?:^|[.\[])deleted(?:[.\[\]]|$)/i.test(name),
          )
        : [];
      const action =
        last === "restore" || last === "destroy" ? last : undefined;
      const collection = before.slice(0, before.lastIndexOf("/"));
      const recordAction = action && isRecordCreationRoute(collection);
      const directKey = last === "deleted" && isRecordCreationRoute(before);
      if (!candidates.length && !recordAction && !directKey) {
        return authorize(c, next);
      }

      c.header("Cache-Control", "private, no-store");
      const context = consistencyContext.getStore();
      if (context) {
        context.queryTag = undefined;
      }
      if (directKey && !candidates.length) {
        throw new HTTPException(404, {
          message: "Not Found error. Unknown route",
        });
      }
      let permissionPath: string;
      let readRoute: string | undefined;
      if (candidates.length) {
        if (isRecordCreationRoute(path)) {
          readRoute = path;
        } else if (
          (last === "count" || UUID_VALUE_REGEX.test(last)) &&
          isRecordCreationRoute(before)
        ) {
          readRoute = before;
        }
        if (
          !readRoute ||
          c.req.method !== "GET" ||
          candidates.length !== 1 ||
          candidates[0][0] !== "deleted" ||
          candidates[0][1] !== "only"
        ) {
          throw new HTTPException(400, {
            message:
              "Validation error. Use deleted=only once on a collection, count or record GET",
          });
        }
        permissionPath = readRoute + "/deleted";
      } else {
        const id = before.slice(collection.length + 1);
        if (
          !recordAction ||
          !UUID_VALUE_REGEX.test(id) ||
          c.req.method !== (action === "restore" ? "POST" : "DELETE")
        ) {
          throw new HTTPException(400, {
            message: "Validation error. Invalid deleted record operation",
          });
        }
        permissionPath = path;
      }

      return authorize(
        c,
        async () => {
          if (c.get(RBAC_PUBLIC_CONTEXT_KEY) !== false) {
            throw new HTTPException(403, {
              message: "Permission error. A private role grant is required",
            });
          }
          if (readRoute) {
            c.set("deletedRecordRoute", readRoute);
          } else {
            c.set("deletedRecordAction", action);
          }
          await next();
        },
        permissionPath,
      );
    });
  }
}
