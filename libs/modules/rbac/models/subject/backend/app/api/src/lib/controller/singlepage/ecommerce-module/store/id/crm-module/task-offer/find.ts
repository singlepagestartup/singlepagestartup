import type { Context } from "hono";
import type { Service } from "../../../../../../../service/singlepage/ecommerce-module/store/id/crm-module/task-offer/find";
import { storeActor, storeRequestError, storeQuery } from "../../../input";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import { z } from "zod";

export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = storeActor(c);
      const query = storeQuery(c);
      const storeId = z.uuid().parse(query["storeId"]);
      const data = await withConsistencySnapshot(() =>
        this.operation.execute(actorId, storeId),
      );
      return c.json({ data });
    } catch (error) {
      storeRequestError(error);
    }
  }
}
