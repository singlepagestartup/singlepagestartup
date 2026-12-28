import type { Service as Subject } from "../../index";
export interface IInput {
  storeId: string;
  before?: string;
}
export class Service {
  constructor(
    protected readonly subject: Pick<
      Subject,
      "providerConnections" | "providerConnectionOperations"
    >,
  ) {}
  async execute(actorId: string, input: IInput) {
    const operations = this.subject.providerConnectionOperations;
    if (!operations)
      throw new Error(
        "Configuration error. The provider execution module is unavailable",
      );
    return operations.list(actorId, input.storeId, input.before);
  }
}
