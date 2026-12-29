import type { Service as Subject } from "../../../index";
import type { ICustomerWorkInputs } from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    customerId: string,
    input: ICustomerWorkInputs["approveCustomerBudget"],
    token?: string,
  ) {
    return this.subject.customerWork.execute(
      customerId,
      { ...input, operation: "approve-budget" },
      token,
    );
  }
}
