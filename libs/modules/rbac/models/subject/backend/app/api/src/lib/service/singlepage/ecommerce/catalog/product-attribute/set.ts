import { z } from "zod";
import type { Service as Subject } from "../../../../index";
import { catalogAttributeValueSchema } from "@sps/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog";

const inputSchema = z
  .object({
    subjectId: z.uuid(),
    productId: z.uuid(),
    data: catalogAttributeValueSchema,
  })
  .strict();
export type IInput = z.input<typeof inputSchema>;

export class Service {
  constructor(protected readonly subject: Pick<Subject, "ecommerceCatalog">) {}
  async execute(props: IInput) {
    const input = inputSchema.parse(props);
    return this.subject.ecommerceCatalog.setAttribute({
      subjectId: input.subjectId,
      data: { ...input.data, owner: { type: "product", id: input.productId } },
    });
  }
}
