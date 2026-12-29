import { z } from "zod";
import type { Service as Subject } from "../../../../index";

const inputSchema = z
  .object({
    subjectId: z.uuid(),
    storeId: z.uuid(),
    attributeId: z.uuid(),
    linkId: z.uuid(),
  })
  .strict();
export type IInput = z.input<typeof inputSchema>;

export class Service {
  constructor(protected readonly subject: Pick<Subject, "ecommerceCatalog">) {}
  async execute(props: IInput) {
    const input = inputSchema.parse(props);
    return this.subject.ecommerceCatalog.deleteRecord(
      "attributes-to-billing-module-currencies",
      {
        subjectId: input.subjectId,
        scope: {
          storeId: input.storeId,
          attributeId: input.attributeId,
          parentColumn: "attributeId",
        },
        id: input.linkId,
        data: { attributeId: input.attributeId },
      },
    );
  }
}
