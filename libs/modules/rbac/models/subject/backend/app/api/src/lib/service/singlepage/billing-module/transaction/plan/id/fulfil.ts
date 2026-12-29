import type { z } from "zod";
import type { transactionPlanFulfilSchema } from "@sps/rbac/models/subject/sdk/model";
import { TransactionOperation } from "../../../../billing/transaction";

export class Service extends TransactionOperation {
  execute(
    actorId: string,
    input: z.output<typeof transactionPlanFulfilSchema>,
  ) {
    return this.command(
      actorId,
      "PlanFulfil",
      input,
      false,
      (statement) =>
        statement.allocate(statement.require(input.transactionId, "fact"), [
          input,
        ]),
      input.transactionId,
    );
  }
}
