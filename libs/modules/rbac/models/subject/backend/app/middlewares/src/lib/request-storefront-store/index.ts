import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import { storefrontStoreSchema } from "@sps/rbac/models/subject/sdk/model";

export class Middleware {
  init(check: (customerId: string, storeId?: string) => Promise<unknown>) {
    return createMiddleware(async (c, next) => {
      c.header("Cache-Control", "private, no-store");
      const store = storefrontStoreSchema.safeParse(c.req.param("store"));
      const id = c.req.param("id");
      if (!store.success || !id)
        throw new HTTPException(400, {
          message: "Validation error. Choose a storefront",
        });
      const storeId = store.data === "primary" ? undefined : store.data;
      try {
        await check(id, storeId);
      } catch (error) {
        const { status, message, details } = getHttpErrorType(error);
        throw new HTTPException(status, { message, cause: details });
      }
      c.set("storefrontStoreId", storeId);
      await next();
    });
  }
}
