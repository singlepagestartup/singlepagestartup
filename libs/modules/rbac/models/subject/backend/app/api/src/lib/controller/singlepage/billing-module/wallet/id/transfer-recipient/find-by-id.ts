import type { Context } from "hono";
import { walletTransferRecipientSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as WalletTransferRecipientFindById } from "../../../../../../service/singlepage/billing-module/wallet/id/transfer-recipient/find-by-id";
import { readWalletInput, walletRequestError } from "../../input";

export class Handler {
  constructor(private readonly operation: WalletTransferRecipientFindById) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        walletTransferRecipientSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
