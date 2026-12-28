import type { Service as Subject } from "../../index";
import type { z } from "zod";
import type { providerReconcileBody } from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
export interface IInput extends z.infer<typeof providerReconcileBody> {
  storeId: string;
  connectionId: string;
  executionId: string;
}
export class Service {
  constructor(
    protected readonly subject: Pick<Subject, "providerConnections">,
  ) {}
  async execute(actorId: string, input: IInput) {
    return this.subject.providerConnections.reconcile(actorId, input);
  }
}
