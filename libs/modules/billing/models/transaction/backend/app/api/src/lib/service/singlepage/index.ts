import Decimal from "decimal.js";
import type { IModel as Currency } from "@sps/billing/models/currency/sdk/model";
import { createService as createBalances } from "@sps/billing/relations/wallets-to-currencies/backend/app/api/src/lib/bootstrap";
import { createService as createParties } from "@sps/billing/relations/transactions-to-wallets/backend/app/api/src/lib/bootstrap";
import type {
  IWalletPosting,
  IWalletOperationType,
} from "@sps/billing/models/transaction/sdk/model";
import { currencyPrecision } from "@sps/shared-utils";
import { WalletPosting } from "./wallet-posting";
import { inject, injectable } from "inversify";
import {
  CRUDService,
  DI,
  type FindServiceProps,
} from "@sps/shared-backend-api";
import type { IModel } from "@sps/billing/models/transaction/sdk/model";
import { Repository } from "../../repository";

const Money = Decimal.clone({ precision: 96 });

@injectable()
export class Service extends CRUDService<IModel> {
  declare repository: Repository;

  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }

  override async find(props?: FindServiceProps) {
    return this.repository.withWalletReceipts(await super.find(props));
  }
  override async findById(props: { id: string }) {
    const row = await super.findById(props);
    return row && (await this.repository.withWalletReceipts([row]))[0];
  }

  protected get walletPostingService() {
    return new WalletPosting(
      this,
      createBalances(this.appAssembly),
      createParties(this.appAssembly),
    );
  }
  creditExternal(input: {
    walletId: string;
    currencyId: string;
    amount: string;
    operationKey: string;
    purpose: string;
  }) {
    return this.walletPostingService.creditExternal(input);
  }

  postWalletOperation(input: IWalletPosting) {
    return this.walletPostingService.post(input);
  }
  walletOperationByKey(
    senderWalletId: string,
    kind: IWalletOperationType,
    key: string,
  ) {
    return this.repository.walletOperationByKey(senderWalletId, kind, key);
  }
  availableBalance(walletId: string, currencyId: string) {
    return this.walletPostingService.availableBalance(walletId, currencyId);
  }
  async externalCreditByKey(key: string) {
    const [record] = await this.find({
      params: {
        filters: {
          and: [
            { column: "operationType", method: "eq", value: "deposit" },
            { column: "operationKey", method: "eq", value: key },
          ],
        },
        limit: 1,
      },
    });
    return record;
  }

  async listWalletOperations(
    walletIds: string[],
    params?: { before?: string; limit?: number },
  ) {
    const limit = Math.max(1, Math.min(100, params?.limit ?? 50));
    if (!walletIds.length) {
      return { items: [], nextCursor: null };
    }
    const rows = await this.repository.walletOperationRows(
      walletIds,
      limit + 1,
      params?.before,
    );
    const items = await this.repository.withWalletReceipts(
      rows.slice(0, limit),
    );
    return {
      items,
      nextCursor: rows.length > limit ? items[limit - 1].id : null,
    };
  }

  async checkPolicyHolds(
    walletId: string,
    currencies: Pick<Currency, "id" | "slug" | "minorUnitDigits">[],
  ) {
    const allowed = new Map(
      currencies.map((currency) => [currency.id, currencyPrecision(currency)]),
    );
    const holds = await this.repository.heldCurrencyPrecisions({ walletId });
    for (const hold of holds) {
      const precision = allowed.get(hold.currencyId);
      if (precision === undefined) {
        throw new Error(
          "Conflict error. Wallet currency still has a balance or open obligation",
        );
      }
      if (hold.precision > precision || hold.amountDigits > precision) {
        throw new Error(
          "Conflict error. Open wallet obligation exceeds currency precision",
        );
      }
    }
  }

  async checkCurrencyPrecision(currencyId: string, digits: number) {
    const [hold] = await this.repository.heldCurrencyPrecisions({ currencyId });
    if (hold && (hold.precision > digits || hold.amountDigits > digits)) {
      throw new Error(
        "Conflict error. Open wallet obligation exceeds currency precision",
      );
    }
  }

  async obligations(walletId: string, currencyId: string) {
    const { reserved, advanced, received } = await this.repository.heldAmounts(
      walletId,
      currencyId,
    );
    return {
      held: new Money(reserved).minus(advanced).plus(received).toFixed(),
    };
  }
}
