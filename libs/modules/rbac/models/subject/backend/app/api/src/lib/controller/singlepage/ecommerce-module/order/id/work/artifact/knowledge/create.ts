import type { Context } from "hono";
import { orderArtifactIds, orderWorkError } from "../../input";
import type { Service } from "../../../../../../../../service/singlepage/ecommerce/order/work/artifact/knowledge/create";

export class Handler {
  constructor(private readonly operation: Service) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, orderId, artifactId } = orderArtifactIds(c);
      c.header("Cache-Control", "private, no-store");
      const data = await this.operation.execute(actorId, orderId, artifactId);
      return c.json({ data });
    } catch (error) {
      throw orderWorkError(error);
    }
  }
}
