import { getHttpErrorType } from "@sps/backend-utils";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import type { IWalletResults } from "@sps/rbac/models/subject/sdk/model";
import { WalletRecipient } from "../../../startup/billing/accounts/access/wallet-recipient";
import { AccountOperation, type IWalletScope } from "./operation";

interface ITransferRecipient extends IWalletScope {
  recipientWalletId: string;
  currencyId: string;
}

export abstract class TransferRecipient extends AccountOperation {
  protected read(
    actorId: string,
    input: ITransferRecipient,
  ): Promise<IWalletResults["transferRecipient"]> {
    return withConsistencySnapshot(async () => {
      const grants = await this.check(actorId, input);
      const { walletId, recipientWalletId, currencyId } = input;
      if (grants && !grants.some((row) => row.currencyId === currencyId))
        throw new Error("Permission error. Store wallet unavailable");
      if (walletId === recipientWalletId) return { bankId: null };
      const offers = await this.bank.available({ walletId, recipientWalletId });
      const transfer = offers.find(
        (offer) =>
          offer.baseCurrencyId === currencyId &&
          offer.quoteCurrencyId === currencyId,
      );
      if (!transfer) return { bankId: null };
      try {
        await new WalletRecipient(this.subject).check(
          recipientWalletId,
          currencyId,
        );
      } catch (error) {
        if ([403, 404].includes(getHttpErrorType(error).status))
          return { bankId: null };
        throw error;
      }
      return { bankId: transfer.storeId };
    });
  }
}
