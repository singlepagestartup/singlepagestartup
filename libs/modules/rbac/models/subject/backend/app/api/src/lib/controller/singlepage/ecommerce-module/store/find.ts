import type { Context } from "hono";
import type { Service } from "../../../../service/singlepage/ecommerce-module/store/find";
import { storeActor, storeRequestError, storeQuery } from "./input";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import { storeListSchema } from "@sps/rbac/models/subject/sdk/model";

export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = storeActor(c);
      const query = storeQuery(c);
      const store = storeListSchema.parse({
        ...query,
        tasks: query["tasks"] === "true",
      });
      const data = await withConsistencySnapshot(() =>
        this.operation.execute(actorId, store.storeSlug, store.tasks),
      );
      return c.json({ data });
    } catch (error) {
      storeRequestError(error);
    }
  }
}
