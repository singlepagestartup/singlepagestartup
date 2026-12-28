import { Service as Operation } from "../../../../service/startup/ecommerce/customer-work/customer-work-for-order";
import type { Context } from "hono";
import { customerOrderDiscussionScopeSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service } from "../../../../service";

import { customerWorkFailure } from "./request";

export class Handler {
  constructor(protected readonly subject: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const customerId = c.req.param("id")!;
      const { id: _actorId, ...scope } = c.req.param();
      const input = customerOrderDiscussionScopeSchema.strict().parse(scope);
      const data = await new Operation(this.subject).execute(customerId, input);
      return c.json({ data });
    } catch (error) {
      customerWorkFailure(error);
    }
  }
}
