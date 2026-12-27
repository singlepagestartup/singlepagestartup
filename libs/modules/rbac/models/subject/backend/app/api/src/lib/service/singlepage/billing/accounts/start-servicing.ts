import { AccountOperation, type IWalletScope } from "./operation";

export abstract class StartServicing extends AccountOperation {
  protected start(actorId: string, input: IWalletScope & { bankId: string }) {
    const { walletId, storeId, bankId } = input;
    return this.lock(
      actorId,
      [walletId],
      storeId ? [storeId] : [],
      async () => {
        await this.check(actorId, input);
        const stores = await this.bank.servicingStoreIds(bankId);
        if (!stores.includes(bankId)) {
          throw new Error(
            "Validation error. Choose a bank with a published service",
          );
        }
        const row = await this.assignments.assign({
          storeId: bankId,
          walletId,
          role: "servicing",
        });
        return { id: row.id };
      },
    );
  }
}
