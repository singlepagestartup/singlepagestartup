import type { Context } from "hono";
import { confirmWalletTransferSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as ConfirmWalletTransfer } from "../../../../../../service/singlepage/billing-module/wallet/id/transfer/confirm";
import { readWalletInput, walletRequestError } from "../../input";

export class Handler {
  constructor(private readonly operation: ConfirmWalletTransfer) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        confirmWalletTransferSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
