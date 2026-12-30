import type { z } from "zod";
import type { transactionCreateSchema } from "@sps/rbac/models/subject/sdk/model";
import { TransactionOperation } from "../../billing/transaction";
import { Service as TransferRecipient } from "../../../startup/billing-module/wallet/id/transfer-recipient/find-by-id";

export class Service extends TransactionOperation {
  execute(actorId: string, input: z.output<typeof transactionCreateSchema>) {
    // A retry must not turn a plan into a recorded fact with identical terms.
    const { state, ...terms } = input;
    return this.command(
      actorId,
      state === "planned" ? "PlanCreate" : "FactCreate",
      terms,
      true,
      async (statement) => {
        if (input.state === "planned" && input.transfer) {
          const { senderWalletId, recipientWalletId } = input.transfer;
          const { bankId } = await new TransferRecipient(this.subject).execute(
            actorId,
            {
              walletId: senderWalletId,
              recipientWalletId,
              currencyId: input.currencyId,
            },
          );
          if (!bankId)
            throw new Error(
              "Validation error. Transfer destination unavailable",
            );
        }
        return statement.create(
          input,
          state,
          input.state === "recorded" ? input.allocations : undefined,
        );
      },
    );
  }
}
