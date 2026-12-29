import type { z } from "zod";
import type { transactionPlanCreateSchema } from "@sps/rbac/models/subject/sdk/model";
import { TransactionOperation } from "../../../billing/transaction";

export class Service extends TransactionOperation {
  execute(
    actorId: string,
    input: z.output<typeof transactionPlanCreateSchema>,
  ) {
    return this.command(actorId, "PlanCreate", input, true, (statement) =>
      statement.create(input, "planned"),
    );
  }
}
