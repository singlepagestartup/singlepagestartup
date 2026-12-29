import type { Context } from "hono";

import type { Service } from "../../../../../../../../service/singlepage/ecommerce-module/store/id/product/find-by-id/image/create";
import {
  storeProductScopeSchema,
  storeProductImageSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { storeActor, storeRequestError, storePath } from "../../../../input";
export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = storeActor(c);
      const scope = storeProductScopeSchema.parse(storePath(c));
      const form = await c.req.formData().catch(() => undefined);
      const [file] = storeProductImageSchema.parse(form?.getAll("file"));
      const data = await this.operation.execute(actorId, scope, file);
      return c.json({ data }, 201);
    } catch (error) {
      storeRequestError(error);
    }
  }
}
