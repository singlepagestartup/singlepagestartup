import { z } from "zod";
import type { Service as Subject } from "../../../../index";
import { catalogStoreCreate } from "@sps/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog";

const inputSchema = z
  .object({ subjectId: z.uuid(), data: catalogStoreCreate })
  .strict();
export type IInput = z.input<typeof inputSchema>;

export class Service {
  constructor(protected readonly subject: Pick<Subject, "ecommerceCatalog">) {}
  async execute(props: IInput) {
    const input = inputSchema.parse(props);
    const catalog = this.subject.ecommerceCatalog;
    return catalog.createRecord(catalog.storeAccess, {
      subjectId: input.subjectId,
      data: { ...input.data },
    });
  }
}
