import type { Service as Subject } from "../../index";
import type { z } from "zod";
import type { providerFundBody } from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
export interface IInput extends z.infer<typeof providerFundBody> {
  storeId: string;
  connectionId: string;
  executionId: string;
  taskId: string;
}
export class Service {
  constructor(
    protected readonly subject: Pick<Subject, "providerConnections">,
  ) {}
  async execute(actorId: string, input: IInput) {
    return this.subject.providerConnections.fund(actorId, input);
  }
}
