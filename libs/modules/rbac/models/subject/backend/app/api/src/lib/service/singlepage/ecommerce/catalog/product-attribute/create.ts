import { z } from "zod";
import type { Service as Subject } from "../../../../index";
import { catalogProductAttributeCreate } from "@sps/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog";

const inputSchema = z
  .object({
    subjectId: z.uuid(),
    storeId: z.uuid(),
    productId: z.uuid(),
    data: catalogProductAttributeCreate,
  })
  .strict();
export type IInput = z.input<typeof inputSchema>;

export class Service {
  constructor(protected readonly subject: Pick<Subject, "ecommerceCatalog">) {}
  async execute(props: IInput) {
    const input = inputSchema.parse(props);
    return this.subject.ecommerceCatalog.createRecord(
      "products-to-attributes",
      {
        subjectId: input.subjectId,
        scope: {
          storeId: input.storeId,
          productId: input.productId,
          parentColumn: "productId",
        },
        data: { ...input.data, productId: input.productId },
      },
    );
  }
}
