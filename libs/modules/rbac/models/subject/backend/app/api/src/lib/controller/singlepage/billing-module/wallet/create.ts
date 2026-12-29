import type { Context } from "hono";
import { createWalletSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as CreateWallet } from "../../../../service/singlepage/billing-module/wallet/create";
import { readWalletInput, walletRequestError } from "./input";

export class Handler {
  constructor(private readonly operation: CreateWallet) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(c, createWalletSchema);
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
