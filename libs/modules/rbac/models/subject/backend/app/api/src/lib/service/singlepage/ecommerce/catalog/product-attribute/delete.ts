import { z } from "zod";
import type { Service as Subject } from "../../../../index";

const inputSchema = z
  .object({
    subjectId: z.uuid(),
    storeId: z.uuid(),
    productId: z.uuid(),
    linkId: z.uuid(),
  })
  .strict();
export type IInput = z.input<typeof inputSchema>;

export class Service {
  constructor(protected readonly subject: Pick<Subject, "ecommerceCatalog">) {}
  async execute(props: IInput) {
    const input = inputSchema.parse(props);
    return this.subject.ecommerceCatalog.deleteRecord(
      "products-to-attributes",
      {
        subjectId: input.subjectId,
        scope: {
          storeId: input.storeId,
          productId: input.productId,
          parentColumn: "productId",
        },
        id: input.linkId,
        data: { productId: input.productId },
      },
    );
  }
}
