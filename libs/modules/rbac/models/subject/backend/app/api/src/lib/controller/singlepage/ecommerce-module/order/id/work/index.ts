import type { Context } from "hono";
import { orderWorkIds, orderWorkError } from "./input";
import type { Service } from "../../../../../../service/singlepage/ecommerce/order/work/read";
import { orderWorkScopeSchema } from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";

export class Handler {
  constructor(private readonly operation: Service) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, orderId } = orderWorkIds(c);
      c.header("Cache-Control", "private, no-store");
      const scope = orderWorkScopeSchema.parse(c.req.query());
      const data = await this.operation.execute(actorId, { ...scope, orderId });
      return c.json({ data });
    } catch (error) {
      throw orderWorkError(error);
    }
  }
}
