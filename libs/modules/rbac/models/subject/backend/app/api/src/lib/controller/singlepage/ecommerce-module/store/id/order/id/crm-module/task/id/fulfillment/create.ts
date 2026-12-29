import type { Context } from "hono";
import type { Service } from "../../../../../../../../../../../service/singlepage/ecommerce-module/store/id/order/id/crm-module/task/id/fulfillment/create";
import {
  storeActor,
  readStoreInput,
  storeRequestError,
} from "../../../../../../../input";
import { storeFulfillSchema } from "@sps/rbac/models/subject/sdk/model";

export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = storeActor(c);
      const input = await readStoreInput(c, storeFulfillSchema);
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      storeRequestError(error);
    }
  }
}
