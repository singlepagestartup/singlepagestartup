import { z } from "zod";
import type { Service as Subject } from "../../../../index";

const inputSchema = z
  .object({
    subjectId: z.uuid(),
    storeId: z.uuid(),
    offerId: z.uuid(),
    linkId: z.uuid(),
  })
  .strict();
export type IInput = z.input<typeof inputSchema>;

export class Service {
  constructor(protected readonly subject: Pick<Subject, "ecommerceCatalog">) {}
  async execute(props: IInput) {
    const input = inputSchema.parse(props);
    return this.subject.ecommerceCatalog.deleteRecord(
      "stores-to-products-to-attributes",
      {
        subjectId: input.subjectId,
        scope: {
          storeId: input.storeId,
          offerId: input.offerId,
          parentColumn: "storesToProductsId",
        },
        id: input.linkId,
        data: { storesToProductsId: input.offerId },
      },
    );
  }
}
