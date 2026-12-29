import type { Context } from "hono";
import { confirmWalletExchangeSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as ConfirmWalletExchange } from "../../../../../../service/singlepage/billing-module/wallet/id/exchange/confirm";
import { readWalletInput, walletRequestError } from "../../input";

export class Handler {
  constructor(private readonly operation: ConfirmWalletExchange) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        confirmWalletExchangeSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
