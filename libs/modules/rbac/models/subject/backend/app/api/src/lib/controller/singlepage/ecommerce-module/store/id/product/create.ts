import type { Context } from "hono";
import { z } from "zod";
import { readProductCreation } from "../../../catalog/offer/input";
import type { Service } from "../../../../../../service/singlepage/ecommerce-module/store/id/product/create";
import { storeProductCreateSchema } from "@sps/rbac/models/subject/sdk/model";
import { storeActor, storeRequestError, storePath } from "../../input";
export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = storeActor(c);
      const { data: body, images } = await readProductCreation(c);
      const values = z
        .record(z.string(), z.unknown())
        .refine((data) => !("storeId" in data || "productId" in data))
        .parse(body);
      const input = storeProductCreateSchema.parse({
        ...values,
        ...storePath(c),
      });
      const data = await this.operation.execute(actorId, input, images);
      return c.json({ data }, 201);
    } catch (error) {
      storeRequestError(error);
    }
  }
}
