import { Service as Operation } from "../../../../service/startup/ecommerce/customer-work/forget-customer-work";
import type { Context } from "hono";
import { customerWorkInputs } from "@sps/rbac/models/subject/sdk/model";
import type { Service } from "../../../../service";

import { customerWorkFailure } from "./request";

export class Handler {
  constructor(protected readonly subject: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const customerId = c.req.param("id")!;
      if ((await c.req.text()).length)
        throw new Error(
          "Validation error. Send the operation key in the query",
        );
      const { id: _actorId, ...scope } = c.req.param();
      const input = customerWorkInputs.forgetCustomerWork
        .strict()
        .parse({ ...scope, operationKey: c.req.query("operationKey") });
      c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
      const data = await new Operation(this.subject).execute(customerId, input);
      return c.json({ data });
    } catch (error) {
      customerWorkFailure(error);
    }
  }
}
