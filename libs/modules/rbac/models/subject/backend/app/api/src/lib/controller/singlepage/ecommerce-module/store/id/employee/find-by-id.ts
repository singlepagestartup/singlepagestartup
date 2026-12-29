import type { Context } from "hono";
import type { Service } from "../../../../../../service/singlepage/ecommerce-module/store/id/employee/find-by-id";
import { storeActor, storeRequestError, storeQuery } from "../../input";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import { storeEmployeeDetailSchema } from "@sps/rbac/models/subject/sdk/model";

export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = storeActor(c);
      const input = storeEmployeeDetailSchema.parse(storeQuery(c));
      const data = await withConsistencySnapshot(() =>
        this.operation.execute(actorId, input),
      );
      return c.json({ data });
    } catch (error) {
      storeRequestError(error);
    }
  }
}
