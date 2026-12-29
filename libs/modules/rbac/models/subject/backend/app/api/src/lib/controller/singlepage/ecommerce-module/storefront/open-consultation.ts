import type { Context } from "hono";
import type { Service } from "../../../../service/singlepage/ecommerce/customer-work/storefront/open-consultation";
import { storefrontError, storefrontScope } from "./input";
import { storefrontOpenConsultationSchema } from "@sps/rbac/models/subject/sdk/model";

export class Handler {
  constructor(protected readonly service: Service) {}
  async execute(c: Context): Promise<Response> {
    c.header("Cache-Control", "private, no-store");
    try {
      const { subjectId, options } = storefrontScope(c);
      const input = storefrontOpenConsultationSchema.parse(
        await c.req.json().catch(() => undefined),
      );
      const data = await this.service.execute(subjectId, input, options);
      c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
      return c.json({ data });
    } catch (error) {
      storefrontError(error);
    }
  }
}
