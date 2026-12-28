import { z } from "zod";
import type { Service as Subject } from "../../../../index";
import { catalogOfferAttributeCreate } from "@sps/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog";

const inputSchema = z
  .object({
    subjectId: z.uuid(),
    storeId: z.uuid(),
    offerId: z.uuid(),
    data: catalogOfferAttributeCreate,
  })
  .strict();
export type IInput = z.input<typeof inputSchema>;

export class Service {
  constructor(protected readonly subject: Pick<Subject, "ecommerceCatalog">) {}
  async execute(props: IInput) {
    const input = inputSchema.parse(props);
    return this.subject.ecommerceCatalog.createRecord(
      "stores-to-products-to-attributes",
      {
        subjectId: input.subjectId,
        scope: {
          storeId: input.storeId,
          offerId: input.offerId,
          parentColumn: "storesToProductsId",
        },
        data: { ...input.data, storesToProductsId: input.offerId },
      },
    );
  }
}
