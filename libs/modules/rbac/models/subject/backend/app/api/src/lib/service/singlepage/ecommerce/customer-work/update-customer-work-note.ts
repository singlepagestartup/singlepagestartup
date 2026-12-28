import type { Service as Subject } from "../../../index";
import type { ICustomerWorkInputs } from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    customerId: string,
    input: ICustomerWorkInputs["updateCustomerWorkNote"],
    token?: string,
  ) {
    if (!input.sourceId) throw new Error("Validation error. Select a note");
    return this.subject.customerWork.execute(
      customerId,
      { ...input, operation: "remember" },
      token,
    );
  }
}
