import type { Context } from "hono";
import { withConsistencySnapshot } from "@sps/shared-backend-api";

import type { Service } from "../../../../../../service/singlepage/ecommerce-module/store/id/product/find-by-id";
import {
  storeProductScopeSchema,
  storeProductDetailSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { storeActor, storeRequestError, storePath } from "../../input";
export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = storeActor(c);
      const scope = storeProductScopeSchema.parse(storePath(c));
      const { ordersOffset } = storeProductDetailSchema
        .strict()
        .parse(c.req.query());
      const data = await withConsistencySnapshot(() =>
        this.operation.execute(actorId, scope, ordersOffset),
      );
      return c.json({ data });
    } catch (error) {
      storeRequestError(error);
    }
  }
}
