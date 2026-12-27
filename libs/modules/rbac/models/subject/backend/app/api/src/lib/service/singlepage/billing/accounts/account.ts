import type { z } from "zod";
import type * as Input from "@sps/rbac/models/subject/sdk/model";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import { AccountOperation, type IWalletScope } from "./operation";
export class Wallet extends AccountOperation {
  execute(actorId: string, input: z.output<typeof Input.walletSchema>) {
    return withConsistencySnapshot(async () => {
      await this.check(actorId, input);
      const overview = await this.overview.read(actorId, input.walletId);
      return overview.wallets[0];
    });
  }
}

export class StoreWallet extends AccountOperation {
  execute(actorId: string, input: z.output<typeof Input.storeWalletSchema>) {
    return withConsistencySnapshot(async () => {
      await this.check(actorId, input);
      const [wallet] = await this.overview.storeWallets(
        actorId,
        input.storeId,
        input.walletId,
      );
      return wallet;
    });
  }
}

abstract class History extends AccountOperation {
  protected read(
    actorId: string,
    input: IWalletScope & { before?: string; limit: number },
  ) {
    return withConsistencySnapshot(async () => {
      const grants = await this.check(actorId, input);
      const currencies = grants
        ? new Set(grants.flatMap((row) => row.currencyId ?? []))
        : undefined;
      return this.overview.history(
        new Set([input.walletId]),
        input.before,
        input.limit,
        currencies,
      );
    });
  }
}

abstract class CurrencyPolicy extends AccountOperation {
  protected update(
    actorId: string,
    input: IWalletScope & { mode: "single" | "multi"; currencyIds: string[] },
  ) {
    const { walletId, storeId, mode, currencyIds } = input;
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
          mode,
          currencyIds,
        );
        return { id: walletId };
      },
    );
  }
}

abstract class StartServicing extends AccountOperation {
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

abstract class EndServicing extends AccountOperation {
  protected end(
    actorId: string,
    input: IWalletScope & { assignmentId: string },
  ) {
    const { walletId, storeId, assignmentId } = input;
    return this.lock(
      actorId,
      [walletId],
      storeId ? [storeId] : [],
      async () => {
        await this.check(actorId, input);
        const [row] = await this.assignments.current({
          walletId,
          role: "servicing",
        });
        if (!row || row.id !== assignmentId) {
          throw new Error("Permission error. Servicing assignment unavailable");
        }
        await this.assignments.endAssignment({ id: assignmentId });
        return { id: assignmentId };
      },
    );
  }
}

export class WalletHistory extends History {
  execute(actorId: string, input: z.output<typeof Input.walletHistorySchema>) {
    return this.read(actorId, input);
  }
}

export class StoreWalletHistory extends History {
  execute(
    actorId: string,
    input: z.output<typeof Input.storeWalletHistorySchema>,
  ) {
    return this.read(actorId, input);
  }
}

export class UpdateWalletCurrencyPolicy extends CurrencyPolicy {
  execute(
    actorId: string,
    input: z.output<typeof Input.updateWalletCurrencyPolicySchema>,
  ) {
    return this.update(actorId, input);
  }
}

export class UpdateStoreWalletCurrencyPolicy extends CurrencyPolicy {
  execute(
    actorId: string,
    input: z.output<typeof Input.updateStoreWalletCurrencyPolicySchema>,
  ) {
    return this.update(actorId, input);
  }
}

export class StartWalletServicing extends StartServicing {
  execute(
    actorId: string,
    input: z.output<typeof Input.startWalletServicingSchema>,
  ) {
    return this.start(actorId, input);
  }
}

export class StartStoreWalletServicing extends StartServicing {
  execute(
    actorId: string,
    input: z.output<typeof Input.startStoreWalletServicingSchema>,
  ) {
    return this.start(actorId, input);
  }
}

export class EndWalletServicing extends EndServicing {
  execute(
    actorId: string,
    input: z.output<typeof Input.endWalletServicingSchema>,
  ) {
    return this.end(actorId, input);
  }
}

export class EndStoreWalletServicing extends EndServicing {
  execute(
    actorId: string,
    input: z.output<typeof Input.endStoreWalletServicingSchema>,
  ) {
    return this.end(actorId, input);
  }
}
