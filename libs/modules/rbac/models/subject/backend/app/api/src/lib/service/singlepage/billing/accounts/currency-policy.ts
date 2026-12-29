import { AccountOperation, type IWalletScope } from "./operation";

export abstract class CurrencyPolicy extends AccountOperation {
  protected update(
    actorId: string,
    input: IWalletScope & { currencyIds: string[] },
  ) {
    const { walletId, storeId, currencyIds } = input;
    return this.lock(
      actorId,
      [walletId],
      storeId ? [storeId] : [],
      async () => {
        await this.check(actorId, input);
        const current = await this.assignments.current({ walletId });
        if (
          current.some(
            (row) => row.currencyId && !currencyIds.includes(row.currencyId),
          )
        ) {
          throw new Error(
            "Conflict error. The policy must support the assigned currencies",
          );
        }
        await this.subject.modules.billing.wallet.updateCurrencyPolicy(
          walletId,
          currencyIds,
        );
        return { id: walletId };
      },
    );
  }
}
