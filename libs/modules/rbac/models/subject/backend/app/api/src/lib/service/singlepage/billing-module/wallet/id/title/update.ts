import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { AccountOperation } from "../../../../billing/accounts/operation";
import { PersonalWallet } from "../../../../../startup/billing/accounts/access/personal-wallet";

export class Service extends AccountOperation {
  execute(
    actorId: string,
    input: z.output<typeof Input.updateWalletTitleSchema>,
  ) {
    const { walletId, title } = input;
    return this.lock(actorId, [walletId], [], async () => {
      const owner = await new PersonalWallet(this.subject).check(
        actorId,
        walletId,
      );
      await this.subject.module.subjectsToBillingModuleWallets.update({
        id: owner.id,
        data: { title },
      });
      return { id: walletId };
    });
  }
}
