import { Service as Operation } from "../../../../service/startup/ecommerce/customer-work/enter-customer-order-discussion";
import type { Context } from "hono";
import { customerWorkInputs } from "@sps/rbac/models/subject/sdk/model";
import type { Service } from "../../../../service";

import { customerWorkFailure, customerWorkInput } from "./request";
import { authorization } from "@sps/backend-utils";

export class Handler {
  constructor(protected readonly subject: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const customerId = c.req.param("id")!;
      const input = await customerWorkInput(
        c,
        customerWorkInputs.enterCustomerOrderDiscussion,
      );
      c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
      const data = await new Operation(this.subject).execute(
        customerId,
        input,
        authorization(c),
      );
      return c.json({ data });
    } catch (error) {
      customerWorkFailure(error);
    }
  }
}
