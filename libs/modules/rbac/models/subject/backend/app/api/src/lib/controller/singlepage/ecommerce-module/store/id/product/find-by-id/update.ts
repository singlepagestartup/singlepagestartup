import type { Context } from "hono";
import { z } from "zod";

import type { Service } from "../../../../../../../service/singlepage/ecommerce-module/store/id/product/find-by-id/update";
import {
  storeProductScopeSchema,
  storeProductUpdateSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { storeActor, storeRequestError, storePath } from "../../../input";
export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = storeActor(c);
      const scope = storeProductScopeSchema.parse(storePath(c));
      const { data: input } = z
        .object({ data: storeProductUpdateSchema })
        .strict()
        .parse(await c.req.json().catch(() => undefined));
      const data = await this.operation.execute(actorId, scope, input);
      return c.json({ data });
    } catch (error) {
      storeRequestError(error);
    }
  }
}
