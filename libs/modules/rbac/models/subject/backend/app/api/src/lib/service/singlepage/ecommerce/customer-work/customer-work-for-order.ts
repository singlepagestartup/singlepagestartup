import type { customerOrderDiscussionScopeSchema } from "@sps/rbac/models/subject/sdk/model";
import type { z } from "zod";
import type { Service as Subject } from "../../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    customerId: string,
    input: z.output<typeof customerOrderDiscussionScopeSchema>,
  ) {
    return this.subject.customerWork.viewForOrder(
      customerId,
      input.storeId,
      input.orderId,
    );
  }
}
