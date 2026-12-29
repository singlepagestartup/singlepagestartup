import type { IWalletHistoryParams } from "@sps/rbac/models/subject/sdk/model";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import { AccountOperation, type IWalletScope } from "./operation";

export abstract class History extends AccountOperation {
  protected read(actorId: string, input: IWalletScope & IWalletHistoryParams) {
    return withConsistencySnapshot(async () => {
      const grants = await this.check(actorId, input);
      const currencies = grants
        ? new Set(grants.flatMap((row) => row.currencyId ?? []))
        : undefined;
      return this.overview.history(
        new Set([input.walletId]),
        {
          before: input.before,
          limit: input.limit,
          transactionId: input.transactionId,
          kind: input.kind,
        },
        currencies,
      );
    });
  }
}
