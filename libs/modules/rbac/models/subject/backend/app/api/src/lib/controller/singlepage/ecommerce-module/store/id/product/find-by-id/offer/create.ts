import type { Context } from "hono";
import { z } from "zod";

import type { Service } from "../../../../../../../../service/singlepage/ecommerce-module/store/id/product/find-by-id/offer/create";
import { storeExistingProductOfferCreateSchema } from "@sps/rbac/models/subject/sdk/model";
import { storeActor, storeRequestError, storePath } from "../../../../input";
export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = storeActor(c);
      const { data: body } = z
        .object({ data: z.unknown() })
        .strict()
        .parse(await c.req.json().catch(() => undefined));
      const values = z
        .record(z.string(), z.unknown())
        .refine((data) => !("storeId" in data || "productId" in data))
        .parse(body);
      const input = storeExistingProductOfferCreateSchema.parse({
        ...values,
        ...storePath(c),
      });
      const data = await this.operation.execute(actorId, input);
      return c.json({ data }, 201);
    } catch (error) {
      storeRequestError(error);
    }
  }
}
