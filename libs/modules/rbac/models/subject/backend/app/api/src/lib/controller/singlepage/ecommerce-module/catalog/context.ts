import type { Context } from "hono";
import type { Service } from "../../../../service/singlepage/ecommerce/catalog/context";
import { catalogSubjectId, catalogError } from "./input";

export class Handler {
  constructor(protected readonly service: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const data = await this.service.execute(catalogSubjectId(c));
      return c.json({ data });
    } catch (error) {
      catalogError(error);
    }
  }
}
