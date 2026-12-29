import type { z } from "zod";
import type { transactionFactCreateSchema } from "@sps/rbac/models/subject/sdk/model";
import { TransactionOperation } from "../../../billing/transaction";

export class Service extends TransactionOperation {
  execute(
    actorId: string,
    input: z.output<typeof transactionFactCreateSchema>,
  ) {
    return this.command(actorId, "FactCreate", input, true, (statement) =>
      statement.create(input, "recorded", input.allocations),
    );
  }
}
