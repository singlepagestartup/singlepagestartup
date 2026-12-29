import type { Service as Subject } from "../../../index";
import type { ICustomerWorkInputs } from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    customerId: string,
    input: ICustomerWorkInputs["rememberCustomerWork"],
    token?: string,
  ) {
    if ("sourceId" in input)
      throw new Error(
        "Validation error. Use the existing note path to edit a note",
      );
    return this.subject.customerWork.execute(
      customerId,
      { ...input, operation: "remember" },
      token,
    );
  }
}
