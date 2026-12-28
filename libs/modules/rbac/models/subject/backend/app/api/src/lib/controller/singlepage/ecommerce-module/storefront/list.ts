import type { Context } from "hono";
import type { Service } from "../../../../service/singlepage/ecommerce/customer-work/storefront/list";
import { storefrontError, storefrontScope } from "./input";

export class Handler {
  constructor(protected readonly service: Service) {}
  async execute(c: Context): Promise<Response> {
    c.header("Cache-Control", "private, no-store");
    try {
      const { subjectId, options } = storefrontScope(c);
      const data = await this.service.execute(subjectId, options);
      return c.json({ data });
    } catch (error) {
      storefrontError(error);
    }
  }
}
