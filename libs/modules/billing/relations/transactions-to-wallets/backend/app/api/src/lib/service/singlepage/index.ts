import { inject, injectable } from "inversify";
import { CRUDService, DI } from "@sps/shared-backend-api";
import type { IModel } from "@sps/billing/relations/transactions-to-wallets/sdk/model";
import { Repository } from "../../repository";

@injectable()
export class Service extends CRUDService<IModel> {
  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: IModel,
  ) {
    if (
      [
        "sender",
        "recipient",
        "advance-recipient",
        "provider",
        "payer",
      ].includes(record.variant)
    ) {
      throw new Error(
        "Conflict error. Wallet parties belong to the financial ledger",
      );
    }
  }

  declare repository: Repository;

  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }

  participants(transactionId: string) {
    return this.repository.participants(transactionId);
  }

  async attachParticipants(
    transactionId: string,
    parties: {
      senderWalletId: string;
      recipientWalletId: string;
      providerWalletId?: string;
    },
  ) {
    const { senderWalletId, recipientWalletId, providerWalletId } = parties;
    return this.repository.inTransaction(async () => {
      await this.create({
        data: { transactionId, walletId: senderWalletId, variant: "sender" },
      });
      await this.create({
        data: {
          transactionId,
          walletId: recipientWalletId,
          variant: "recipient",
        },
      });
      if (providerWalletId) {
        await this.create({
          data: {
            transactionId,
            walletId: providerWalletId,
            variant: "provider",
          },
        });
      }
    });
  }
}
