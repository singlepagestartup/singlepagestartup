import type { Context } from "hono";
import { z } from "zod";

import type { Service } from "../../../../../../../service/singlepage/ecommerce-module/store/id/directory/find-by-id/update";
import {
  storeScopeSchema,
  storeCatalogDirectoryKindSchema,
  storeDirectoryRecordSchema,
  storeCatalogDirectoryUpdateSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { storeActor, storeRequestError } from "../../../input";
export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = storeActor(c);
      const storeId = storeScopeSchema.parse({
        storeId: c.req.param("storeId"),
      }).storeId;
      const kind = storeCatalogDirectoryKindSchema.parse(c.req.param("kind"));
      const { recordId } = storeDirectoryRecordSchema.parse({
        recordId: c.req.param("recordId"),
      });
      const token = c.req
        .header("Authorization")
        ?.match(/^Bearer (\S+)$/i)?.[1];
      const { data: input } = z
        .object({ data: storeCatalogDirectoryUpdateSchema })
        .strict()
        .parse(await c.req.json().catch(() => undefined));
      if (kind !== input.kind)
        throw new Error(
          "Validation error. Directory does not match the submitted record",
        );
      const data = await this.operation.execute(
        actorId,
        storeId,
        recordId,
        input,
        token,
      );
      return c.json({ data });
    } catch (error) {
      storeRequestError(error);
    }
  }
}
