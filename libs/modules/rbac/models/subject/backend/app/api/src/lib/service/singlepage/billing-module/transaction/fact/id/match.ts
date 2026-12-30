import type { z } from "zod";
import type { transactionFactMatchSchema } from "@sps/rbac/models/subject/sdk/model";
import { TransactionOperation } from "../../../../billing/transaction";

export class Service extends TransactionOperation {
  execute(actorId: string, input: z.output<typeof transactionFactMatchSchema>) {
    return this.command(
      actorId,
      "FactMatch",
      input,
      false,
      (statement) => statement.replace(input.factId, input.postedId),
      input.postedId,
    );
  }
}
