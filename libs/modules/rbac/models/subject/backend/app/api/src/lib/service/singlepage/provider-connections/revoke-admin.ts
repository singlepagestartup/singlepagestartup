import type { Service as Subject } from "../../index";
export interface IInput {
  agentSubjectId: string;
  connectionId: string;
  expectedVersion: string;
}
export class Service {
  constructor(
    protected readonly subject: Pick<Subject, "providerConnections">,
  ) {}
  async execute(actorId: string, input: IInput) {
    const { agentSubjectId, ...body } = input;
    return this.subject.providerConnections.revoke(actorId, {
      ...body,
      subjectId: agentSubjectId,
      storeId: undefined,
    });
  }
}
