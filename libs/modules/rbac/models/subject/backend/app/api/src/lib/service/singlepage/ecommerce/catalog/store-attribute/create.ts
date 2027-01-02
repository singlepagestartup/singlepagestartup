import { z } from "zod";
import type { Service as Subject } from "../../../../index";
import { catalogStoreAttributeCreate } from "@sps/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog";

const inputSchema = z
  .object({
    subjectId: z.uuid(),
    storeId: z.uuid(),
    data: catalogStoreAttributeCreate,
  })
  .strict();
export type IInput = z.input<typeof inputSchema>;

export class Service {
  constructor(protected readonly subject: Pick<Subject, "ecommerceCatalog">) {}
  async execute(props: IInput) {
    const input = inputSchema.parse(props);
    const catalog = this.subject.ecommerceCatalog;
    return catalog.createRecord(catalog.storeAttributeAccess, {
      subjectId: input.subjectId,
      scope: { storeId: input.storeId, parentColumn: "storeId" },
      data: { ...input.data, storeId: input.storeId },
    });
  }
}
