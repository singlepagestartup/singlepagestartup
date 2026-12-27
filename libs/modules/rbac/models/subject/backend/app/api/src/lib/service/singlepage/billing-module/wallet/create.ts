import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { AccountOperation } from "../../billing/accounts/operation";
import { PersonalWallet } from "../../../startup/billing/accounts/access/personal-wallet";

export class Service extends AccountOperation {
  execute(actorId: string, command: z.output<typeof Input.createWalletSchema>) {
    const ownership = this.subject.module.subjectsToBillingModuleWallets;
    const { billing } = this.subject.modules;
    return this.subject.repository.withWalletLocks(
      ["owner:" + actorId],
      async () => {
        let walletId: string;
        if (!(await ownership.defaultWallet(actorId))) {
          walletId = await ownership.ensureDefaultWallet(actorId);
          const owner = await new PersonalWallet(this.subject).check(
            actorId,
            walletId,
          );
          await ownership.update({
            id: owner.id,
            data: { title: command.title },
          });
        } else {
          const wallet = await billing.wallet.create({
            data: { variant: "default" },
          });
          walletId = wallet.id;
          await ownership.create({
            data: {
              title: command.title,
              subjectId: actorId,
              billingModuleWalletId: walletId,
              variant: "secondary",
            },
          });
        }
        await billing.wallet.updateCurrencyPolicy(
          walletId,
          command.mode,
          command.currencyIds,
        );
        return { id: walletId };
      },
    );
  }
}
