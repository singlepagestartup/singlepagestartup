import { z } from "zod";
import type { Service as Subject } from "../../../../index";
import { catalogProductUpdate } from "@sps/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog";

const inputSchema = z
  .object({
    subjectId: z.uuid(),
    productId: z.uuid(),
    data: catalogProductUpdate,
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
    const catalog = this.subject.ecommerceCatalog;
    return catalog.updateRecord(catalog.productAccess, {
      subjectId: input.subjectId,
      id: input.productId,
      data: { ...data },
    });
  }
}
