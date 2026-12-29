import type { Context } from "hono";
import type { Service } from "../../../../service/singlepage/ecommerce/customer-work/storefront/resume";
import { storefrontError, storefrontScope, assertEmptyBody } from "./input";
import { z } from "zod";

export class Handler {
  constructor(protected readonly service: Service) {}
  async execute(c: Context): Promise<Response> {
    c.header("Cache-Control", "private, no-store");
    try {
      const { subjectId, options } = storefrontScope(c);
      const taskId = z.uuid().parse(c.req.param("taskId"));
      await assertEmptyBody(c);
      const data = await this.service.execute(subjectId, taskId, options);
      c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
      return c.json({ data });
    } catch (error) {
      storefrontError(error);
    }
  }
}
