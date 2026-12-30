import type { z } from "zod";
import type { transactionFactCorrectSchema } from "@sps/rbac/models/subject/sdk/model";
import { TransactionOperation } from "../../../../billing/transaction";

export class Service extends TransactionOperation {
  execute(
    actorId: string,
    input: z.output<typeof transactionFactCorrectSchema>,
  ) {
    return this.command(actorId, "FactCorrect", input, true, (statement) =>
      statement.replace(input.factId, input, input.allocations),
    );
  }
}
