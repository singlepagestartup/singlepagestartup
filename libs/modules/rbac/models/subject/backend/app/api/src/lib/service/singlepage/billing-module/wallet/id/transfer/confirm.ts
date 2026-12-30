import type { z } from "zod";
import {
  route,
  type confirmWalletTransferSchema,
} from "@sps/rbac/models/subject/sdk/model";
import type { SubjectServiceDependencies } from "../../../..";
import type { AccountServices } from "../../../../../startup/billing/accounts/access";
import { Confirm } from "../../../../billing/accounts/orders/confirm";

export class Service extends Confirm {
  constructor(
    protected override readonly subject: AccountServices &
      SubjectServiceDependencies<
        "isAuthorizedService" | "billingModuleTransactionFindByIdPlanFulfil"
      >,
  ) {
    super(subject);
  }

  async execute(
    actorId: string,
    c: z.infer<typeof confirmWalletTransferSchema>,
  ) {
    const { planId } = c;
    return this.post(
      actorId,
      { ...c, storeId: undefined },
      { operationType: "transfer" },
      planId
        ? async (quote, transactionId) => {
            await this.subject.isAuthorizedService.authorizeSubject(actorId, {
              type: "HTTP",
              method: "POST",
              route: `${route}/${actorId}/billing-module/transactions/plans/${planId}/fulfilments/${transactionId}`,
            });
            await this.subject.billingModuleTransactionFindByIdPlanFulfil.execute(
              actorId,
              {
                key: "transfer:" + quote.id,
                transactionId,
                planId,
                amount: quote.credit,
                complete: c.complete ?? false,
              },
              { quote, expectedRemaining: c.expectedRemaining },
            );
          }
        : undefined,
    );
  }
}
