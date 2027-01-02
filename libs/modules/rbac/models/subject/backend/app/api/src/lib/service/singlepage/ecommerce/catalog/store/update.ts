import { z } from "zod";
import type { Service as Subject } from "../../../../index";
import { catalogStoreUpdate } from "@sps/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog";

const inputSchema = z
  .object({
    subjectId: z.uuid(),
    storeId: z.uuid(),
    data: catalogStoreUpdate,
    expectedUpdatedAt: z.iso.datetime().optional(),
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
    return catalog.updateRecord(catalog.storeAccess, {
      subjectId: input.subjectId,
      id: input.storeId,
      expectedUpdatedAt: input.expectedUpdatedAt,
      data: { ...data },
    });
  }
}
