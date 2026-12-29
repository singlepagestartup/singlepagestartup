import type { Context } from "hono";
import { z } from "zod";

import type { Service } from "../../../../../../service/singlepage/ecommerce-module/store/id/directory/create";
import {
  storeScopeSchema,
  storeCatalogDirectoryKindSchema,
  storeCatalogDirectoryCreateSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { storeActor, storeRequestError } from "../../input";
export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = storeActor(c);
      const storeId = storeScopeSchema.parse({
        storeId: c.req.param("storeId"),
      }).storeId;
      const kind = storeCatalogDirectoryKindSchema.parse(c.req.param("kind"));
      const { data: input } = z
        .object({ data: storeCatalogDirectoryCreateSchema })
        .strict()
        .parse(await c.req.json().catch(() => undefined));
      if (kind !== input.kind)
        throw new Error(
          "Validation error. Directory does not match the submitted record",
        );
      const data = await this.operation.execute(actorId, storeId, input);
      return c.json({ data }, 201);
    } catch (error) {
      storeRequestError(error);
    }
  }
}
