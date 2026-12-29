import type { Context } from "hono";
import type { Service } from "../../../../service/singlepage/ecommerce/customer-work/storefront/order-recommendation";
import { storefrontError, storefrontScope, assertEmptyBody } from "./input";
import { z } from "zod";

export class Handler {
  constructor(protected readonly service: Service) {}
  async execute(c: Context): Promise<Response> {
    c.header("Cache-Control", "private, no-store");
    try {
      const { subjectId, options } = storefrontScope(c);
      const messageId = z.uuid().parse(c.req.param("messageId"));
      const productId = z.uuid().parse(c.req.param("productId"));
      await assertEmptyBody(c);
      const data = await this.service.execute(
        subjectId,
        { messageId, productId },
        options,
      );
      c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
      return c.json({ data });
    } catch (error) {
      storefrontError(error);
    }
  }
}
