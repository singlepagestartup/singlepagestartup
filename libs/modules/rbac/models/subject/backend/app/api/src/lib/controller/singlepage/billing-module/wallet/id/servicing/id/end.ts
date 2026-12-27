import type { Context } from "hono";
import { endWalletServicingSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as EndWalletServicing } from "../../../../../../../service/singlepage/billing-module/wallet/id/servicing/id/end";
import { readWalletInput, walletRequestError } from "../../../input";

export class Handler {
  constructor(private readonly operation: EndWalletServicing) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        endWalletServicingSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
