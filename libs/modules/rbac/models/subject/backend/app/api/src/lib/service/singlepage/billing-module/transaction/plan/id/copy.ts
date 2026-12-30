import type { z } from "zod";
import type { transactionPlanCopySchema } from "@sps/rbac/models/subject/sdk/model";
import { TransactionOperation } from "../../../../billing/transaction";

export class Service extends TransactionOperation {
  execute(actorId: string, input: z.output<typeof transactionPlanCopySchema>) {
    return this.command(actorId, "PlanCopy", input, true, (statement) =>
      statement.copy(input.planId, input.eventAt),
    );
  }
}
