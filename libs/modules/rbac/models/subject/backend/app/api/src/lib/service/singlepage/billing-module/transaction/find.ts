import type { z } from "zod";
import type { transactionFindSchema } from "@sps/rbac/models/subject/sdk/model";
import { TransactionOperation } from "../../billing/transaction";

export class Service extends TransactionOperation {
  execute(actorId: string, input: z.output<typeof transactionFindSchema>) {
    return this.read(actorId, input);
  }
}
