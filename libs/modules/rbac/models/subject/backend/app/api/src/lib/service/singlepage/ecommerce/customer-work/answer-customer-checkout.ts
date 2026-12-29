import type { Service as Subject } from "../../../index";
import type { ICustomerWorkInputs } from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    customerId: string,
    input: ICustomerWorkInputs["answerCustomerCheckout"],
    token?: string,
  ) {
    const { messageId, value, ...scope } = input;
    return this.subject.customerWork.execute(
      customerId,
      {
        ...scope,
        operation: "chat-checkout",
        input: { kind: "button", messageId, value },
      },
      token,
    );
  }
}
