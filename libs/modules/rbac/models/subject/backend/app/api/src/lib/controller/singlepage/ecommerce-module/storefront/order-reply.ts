import type { Context } from "hono";
import type { Service } from "../../../../service/singlepage/ecommerce/customer-work/storefront/order-reply";
import { storefrontError, storefrontScope } from "./input";
import { storefrontDialogOrderSchema } from "@sps/rbac/models/subject/sdk/model";
import { z } from "zod";

export class Handler {
  constructor(protected readonly service: Service) {}
  async execute(c: Context): Promise<Response> {
    c.header("Cache-Control", "private, no-store");
    try {
      const { subjectId, options } = storefrontScope(c);
      const messageId = z.uuid().parse(c.req.param("messageId"));
      const productId = z.uuid().toLowerCase().parse(c.req.param("productId"));
      const input = storefrontDialogOrderSchema.parse(
        await c.req.json().catch(() => undefined),
      );
      const data = await this.service.execute(
        subjectId,
        { ...input, messageId, productId },
        options,
      );
      c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
      return c.json({ data });
    } catch (error) {
      storefrontError(error);
    }
  }
}
