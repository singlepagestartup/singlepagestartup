import type { Context } from "hono";
import type { Service } from "../../../../../../../service/singlepage/ecommerce-module/store/id/crm-module/funnel/find";
import { storeActor, storeRequestError, pageQuery } from "../../../input";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import { crmWorkspaceFunnelListSchema } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-workspace";

export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = storeActor(c);
      const input = crmWorkspaceFunnelListSchema.parse(pageQuery(c));
      const data = await withConsistencySnapshot(() =>
        this.operation.execute(actorId, input),
      );
      return c.json({ data });
    } catch (error) {
      storeRequestError(error);
    }
  }
}
