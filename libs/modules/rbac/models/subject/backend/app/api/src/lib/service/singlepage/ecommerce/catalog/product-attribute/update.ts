import { z } from "zod";
import type { Service as Subject } from "../../../../index";
import { catalogProductAttributeUpdate } from "@sps/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog";

const inputSchema = z
  .object({
    subjectId: z.uuid(),
    storeId: z.uuid(),
    productId: z.uuid(),
    linkId: z.uuid(),
    data: catalogProductAttributeUpdate,
  })
  .strict();
export type IInput = z.input<typeof inputSchema>;

export class Service {
  constructor(protected readonly subject: Pick<Subject, "ecommerceCatalog">) {}
  async execute(props: IInput) {
    const input = inputSchema.parse(props);
    const data = Object.fromEntries(
      Object.entries(input.data).filter(([field]) =>
        Object.hasOwn(props.data, field),
      ),
    );
    if (!Object.keys(data).length)
      throw new Error("Validation error. Supply at least one change");
    return this.subject.ecommerceCatalog.updateRecord(
      "products-to-attributes",
      {
        subjectId: input.subjectId,
        scope: {
          storeId: input.storeId,
          productId: input.productId,
          parentColumn: "productId",
        },
        id: input.linkId,
        data: { ...data, productId: input.productId },
      },
    );
  }
}
