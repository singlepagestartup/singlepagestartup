import type { Service as Subject } from "../../index";
import type { z } from "zod";
import type { providerRotateBody } from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
export interface IInput extends z.infer<typeof providerRotateBody> {
  agentSubjectId: string;
  connectionId: string;
}
export class Service {
  constructor(
    protected readonly subject: Pick<Subject, "providerConnections">,
  ) {}
  async execute(actorId: string, input: IInput) {
    const { agentSubjectId, ...body } = input;
    return this.subject.providerConnections.rotate(actorId, {
      ...body,
      subjectId: agentSubjectId,
      storeId: undefined,
    });
  }
}
