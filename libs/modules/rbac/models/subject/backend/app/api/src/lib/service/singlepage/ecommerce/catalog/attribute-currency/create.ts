import { z } from "zod";
import type { Service as Subject } from "../../../../index";
import { catalogAttributeCurrencyCreate } from "@sps/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog";

const inputSchema = z
  .object({
    subjectId: z.uuid(),
    storeId: z.uuid(),
    attributeId: z.uuid(),
    data: catalogAttributeCurrencyCreate,
  })
  .strict();
export type IInput = z.input<typeof inputSchema>;

export class Service {
  constructor(protected readonly subject: Pick<Subject, "ecommerceCatalog">) {}
  async execute(props: IInput) {
    const input = inputSchema.parse(props);
    return this.subject.ecommerceCatalog.createRecord(
      "attributes-to-billing-module-currencies",
      {
        subjectId: input.subjectId,
        scope: {
          storeId: input.storeId,
          attributeId: input.attributeId,
          parentColumn: "attributeId",
        },
        data: { ...input.data, attributeId: input.attributeId },
      },
    );
  }
}
