import type { Context } from "hono";
import { walletSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Wallet } from "../../../../service/singlepage/billing-module/wallet/find-by-id";
import { readWalletInput, walletRequestError } from "./input";

export class Handler {
  constructor(private readonly operation: Wallet) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(c, walletSchema);
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
