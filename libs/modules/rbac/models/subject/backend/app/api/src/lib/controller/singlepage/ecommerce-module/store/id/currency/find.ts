import type { Context } from "hono";
import { withConsistencySnapshot } from "@sps/shared-backend-api";

import type { Service } from "../../../../../../service/singlepage/ecommerce-module/store/id/currency/find";
import { storeScopeSchema } from "@sps/rbac/models/subject/sdk/model";
import { storeActor, storeRequestError } from "../../input";
export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = storeActor(c);
      const storeId = storeScopeSchema.parse({
        storeId: c.req.param("storeId"),
      }).storeId;
      const data = await withConsistencySnapshot(() =>
        this.operation.execute(actorId, storeId),
      );
      return c.json({ data });
    } catch (error) {
      storeRequestError(error);
    }
  }
}
