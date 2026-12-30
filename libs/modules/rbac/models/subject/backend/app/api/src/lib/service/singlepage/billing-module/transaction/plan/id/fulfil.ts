import type { IBankQuote } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type { z } from "zod";
import type { transactionPlanFulfilSchema } from "@sps/rbac/models/subject/sdk/model";
import { TransactionOperation } from "../../../../billing/transaction";

export class Service extends TransactionOperation {
  execute(
    actorId: string,
    input: z.output<typeof transactionPlanFulfilSchema>,
    transfer?: { quote: IBankQuote; expectedRemaining?: string },
  ) {
    return this.command(
      actorId,
      "PlanFulfil",
      input,
      false,
      (statement) => {
        const covered =
          transfer &&
          statement.checkTransfer(
            input.planId,
            transfer.quote,
            transfer.expectedRemaining,
          );
        return statement.allocate(
          statement.require(input.transactionId, "fact"),
          [{ ...input, complete: covered || input.complete }],
        );
      },
      input.transactionId,
    );
  }
}
