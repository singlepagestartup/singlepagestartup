import type { Context } from "hono";
import type {
  Service,
  IInput,
} from "../../../../../service/singlepage/ecommerce/catalog/attribute-currency/update";
import { readCatalogInput, catalogError } from "../input";

export class Handler {
  constructor(protected readonly service: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const input = await readCatalogInput(c);
      const data = await this.service.execute(input as IInput);
      return c.json({ data }, 200);
    } catch (error) {
      catalogError(error);
    }
  }
}
