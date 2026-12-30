import type { z } from "zod";
import type { transactionPlanCancelSchema } from "@sps/rbac/models/subject/sdk/model";
import { TransactionOperation } from "../../../../billing/transaction";

export class Service extends TransactionOperation {
  execute(
    actorId: string,
    input: z.output<typeof transactionPlanCancelSchema>,
  ) {
    return this.command(actorId, "PlanCancel", input, false, (statement) =>
      statement.finish(input.planId, "cancelled"),
    );
  }
}
