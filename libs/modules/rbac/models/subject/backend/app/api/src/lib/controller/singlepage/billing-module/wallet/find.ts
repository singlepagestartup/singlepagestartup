import type { Context } from "hono";
import { z } from "zod";
import type { Service as Wallets } from "../../../../service/singlepage/billing-module/wallet/find";
import { readWalletInput, walletRequestError } from "./input";

export class Handler {
  constructor(private readonly operation: Wallets) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId } = await readWalletInput(c, z.strictObject({}));
      const data = await this.operation.execute(actorId);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
