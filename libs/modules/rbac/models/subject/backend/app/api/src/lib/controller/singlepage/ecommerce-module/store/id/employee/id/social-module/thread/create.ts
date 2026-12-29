import type { Context } from "hono";
import type { Service } from "../../../../../../../../../service/singlepage/ecommerce-module/store/id/employee/id/social-module/thread/create";
import {
  storeActor,
  readStoreInput,
  storeRequestError,
} from "../../../../../input";
import { storeCreateEmployeeThreadSchema } from "@sps/rbac/models/subject/sdk/model";

export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = storeActor(c);
      const input = await readStoreInput(c, storeCreateEmployeeThreadSchema);
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      storeRequestError(error);
    }
  }
}
