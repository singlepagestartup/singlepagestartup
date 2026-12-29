import type { Context } from "hono";
import { createWalletAccountingTransferSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as CreateWalletAccountingTransfer } from "../../../../../../service/singlepage/billing-module/wallet/id/accounting-transfer/create";
import { readWalletInput, walletRequestError } from "../../input";

export class Handler {
  constructor(private readonly operation: CreateWalletAccountingTransfer) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        createWalletAccountingTransferSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
