import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import type { AccountServices } from "../../../../../startup/billing/accounts/access";

export class Service {
  constructor(protected readonly subject: AccountServices) {}

  execute(
    actorId: string,
    input: z.output<typeof Input.createWalletAccountingTransferSchema>,
  ) {
    const { walletId, ...terms } = input;
    return this.subject.repository.withWalletLocks(
      [walletId],
      async () => {
        const receipt =
          await this.subject.modules.billing.transaction.postAccountingTransfer(
            {
              ...terms,
              senderWalletId: walletId,
            },
          );
        const links = this.subject.module.subjectsToBillingModuleTransactions;
        const initiator = (await links.initiators([receipt.id])).get(
          receipt.id,
        );
        if (initiator && initiator !== actorId) {
          throw new Error(
            "Conflict error. Accounting key belongs to a different operator",
          );
        }
        if (!initiator) await links.recordInitiator(actorId, receipt.id);
        return { receiptId: receipt.id };
      },
      true,
    );
  }
}
