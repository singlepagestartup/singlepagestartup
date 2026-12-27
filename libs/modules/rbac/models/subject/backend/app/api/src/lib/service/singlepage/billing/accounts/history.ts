import { withConsistencySnapshot } from "@sps/shared-backend-api";
import { AccountOperation, type IWalletScope } from "./operation";

export abstract class History extends AccountOperation {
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
