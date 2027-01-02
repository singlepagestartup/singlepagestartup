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
    const catalog = this.subject.ecommerceCatalog;
    return catalog.deleteRecord(catalog.offerLinkAccess, {
      subjectId: input.subjectId,
      scope: {
        storeId: input.storeId,
        offerId: input.offerId,
        parentColumn: "sourceStoresToProductsId",
      },
      id: input.linkId,
      data: { sourceStoresToProductsId: input.offerId },
    });
  }
}
