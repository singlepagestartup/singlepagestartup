import type { Context } from "hono";
import { withConsistencySnapshot } from "@sps/shared-backend-api";

import type { Service } from "../../../../../../service/singlepage/ecommerce-module/store/id/directory/find-by-id";
import {
  storeScopeSchema,
  storeCatalogDirectoryKindSchema,
  storeDirectoryRecordSchema,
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
      const { recordId } = storeDirectoryRecordSchema.parse({
        recordId: c.req.param("recordId"),
      });
      const token = c.req
        .header("Authorization")
        ?.match(/^Bearer (\S+)$/i)?.[1];
      const data = await withConsistencySnapshot(() =>
        this.operation.execute(actorId, storeId, kind, recordId, token),
      );
      return c.json({ data });
    } catch (error) {
      storeRequestError(error);
    }
  }
}
