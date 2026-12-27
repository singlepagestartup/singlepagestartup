import type { Context } from "hono";
import { confirmWalletFundingSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as ConfirmWalletFunding } from "../../../../../../../service/singlepage/billing-module/wallet/id/store-funding/id/confirm";
import { readWalletInput, walletRequestError } from "../../../input";

export class Handler {
  constructor(private readonly operation: ConfirmWalletFunding) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        confirmWalletFundingSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
