import type { z } from "zod";
import type { transactionPlanCompleteSchema } from "@sps/rbac/models/subject/sdk/model";
import { TransactionOperation } from "../../../../billing/transaction";

export class Service extends TransactionOperation {
  execute(
    actorId: string,
    input: z.output<typeof transactionPlanCompleteSchema>,
  ) {
    return this.command(actorId, "PlanComplete", input, false, (statement) =>
      statement.finish(input.planId, "done"),
    );
  }
}
