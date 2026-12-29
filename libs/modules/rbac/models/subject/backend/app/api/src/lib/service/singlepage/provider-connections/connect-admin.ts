import type { Service as Subject } from "../../index";
import type { z } from "zod";
import type { providerConnectBody } from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
export interface IInput extends z.infer<typeof providerConnectBody> {
  agentSubjectId: string;
}
export class Service {
  constructor(
    protected readonly subject: Pick<Subject, "providerConnections">,
  ) {}
  async execute(actorId: string, input: IInput) {
    const { agentSubjectId, ...body } = input;
    return this.subject.providerConnections.connect(actorId, {
      ...body,
      subjectId: agentSubjectId,
      storeId: undefined,
    });
  }
}
