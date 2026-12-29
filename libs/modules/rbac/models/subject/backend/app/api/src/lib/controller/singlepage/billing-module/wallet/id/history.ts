import type { Context } from "hono";
import { walletHistorySchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as WalletHistory } from "../../../../../service/singlepage/billing-module/wallet/id/history";
import { readWalletInput, walletRequestError } from "../input";

export class Handler {
  constructor(private readonly operation: WalletHistory) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(c, walletHistorySchema);
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
