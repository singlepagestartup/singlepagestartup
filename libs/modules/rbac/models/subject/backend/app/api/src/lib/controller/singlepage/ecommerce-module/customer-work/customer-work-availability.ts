import { Service as Operation } from "../../../../service/startup/ecommerce/customer-work/customer-work-availability";
import type { Context } from "hono";
import { customerWorkOfferScopeSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service } from "../../../../service";

import { customerWorkFailure } from "./request";

export class Handler {
  constructor(protected readonly subject: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const customerId = c.req.param("id")!;
      const { id: _actorId, ...scope } = c.req.param();
      const input = customerWorkOfferScopeSchema.strict().parse(scope);
      if (Object.keys(c.req.query()).length)
        throw new Error("Validation error. Specify the offer in the path");
      const data = await new Operation(this.subject).execute(customerId, input);
      return c.json({ data });
    } catch (error) {
      customerWorkFailure(error);
    }
  }
}
