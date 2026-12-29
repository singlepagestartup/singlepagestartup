import type { Context } from "hono";
import type { Service } from "../../../../service/singlepage/ecommerce/customer-work/storefront/order-product";
import { storefrontError, storefrontScope } from "./input";
import { storefrontOrderProductSchema } from "@sps/rbac/models/subject/sdk/model";
import { z } from "zod";

export class Handler {
  constructor(protected readonly service: Service) {}
  async execute(c: Context): Promise<Response> {
    c.header("Cache-Control", "private, no-store");
    try {
      const { subjectId, options } = storefrontScope(c);
      const productId = z.uuid().parse(c.req.param("productId"));
      const input = storefrontOrderProductSchema.parse(
        await c.req.json().catch(() => undefined),
      );
      const data = await this.service.execute(
        subjectId,
        { ...input, productId },
        options,
      );
      c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
      return c.json({ data });
    } catch (error) {
      storefrontError(error);
    }
  }
}
