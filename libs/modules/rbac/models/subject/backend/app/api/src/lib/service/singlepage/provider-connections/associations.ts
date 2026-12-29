import type { Service as Subject } from "../../index";
export interface IInput {
  storeId: string;
}
export class Service {
  constructor(
    protected readonly subject: Pick<Subject, "providerConnections">,
  ) {}
  async execute(actorId: string, input: IInput) {
    return this.subject.providerConnections.associations(
      actorId,
      input.storeId,
    );
  }
}
