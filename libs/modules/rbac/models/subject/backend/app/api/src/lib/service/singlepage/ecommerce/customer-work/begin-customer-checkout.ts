import type { Service as Subject } from "../../../index";
import type { ICustomerWorkInputs } from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    customerId: string,
    input: ICustomerWorkInputs["beginCustomerCheckout"],
    token?: string,
  ) {
    return this.subject.customerWork.execute(
      customerId,
      { ...input, operation: "chat-checkout", input: { kind: "begin" } },
      token,
    );
  }
}
