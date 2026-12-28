import type { Service as Subject } from "../../../../index";
import type { IChannelOptions } from "./index";

export class Service {
  constructor(protected readonly subject: Pick<Subject, "storefront">) {}
  async execute(customerId: string, taskId: string, options: IChannelOptions) {
    return this.subject.storefront.resumeConversation(
      customerId,
      taskId,
      options,
    );
  }
}
