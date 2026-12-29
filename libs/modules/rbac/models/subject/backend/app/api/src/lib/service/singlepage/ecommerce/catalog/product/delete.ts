import { z } from "zod";
import type { Service as Subject } from "../../../../index";

const inputSchema = z
  .object({ subjectId: z.uuid(), productId: z.uuid() })
  .strict();
export type IInput = z.input<typeof inputSchema>;

export class Service {
  constructor(protected readonly subject: Pick<Subject, "ecommerceCatalog">) {}
  async execute(props: IInput) {
    const input = inputSchema.parse(props);
    return this.subject.ecommerceCatalog.deleteRecord("products", {
      subjectId: input.subjectId,
      id: input.productId,
    });
  }
}
