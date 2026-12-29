import type { Context } from "hono";
import { updateWalletTitleSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as UpdateWalletTitle } from "../../../../../../service/singlepage/billing-module/wallet/id/title/update";
import { readWalletInput, walletRequestError } from "../../input";

export class Handler {
  constructor(private readonly operation: UpdateWalletTitle) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        updateWalletTitleSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
