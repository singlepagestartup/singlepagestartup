import type { Context } from "hono";
import { startWalletServicingSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as StartWalletServicing } from "../../../../../../service/singlepage/billing-module/wallet/id/servicing/start";
import { readWalletInput, walletRequestError } from "../../input";

export class Handler {
  constructor(private readonly operation: StartWalletServicing) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        startWalletServicingSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
