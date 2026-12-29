import type { Context } from "hono";
import { transactionPlanCreateSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service } from "../../../../../service/singlepage/billing-module/transaction/plan/create";
import { readWalletInput, walletRequestError } from "../../wallet/input";

export class Handler {
  constructor(private readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        transactionPlanCreateSchema,
      );
      const data = await this.operation.execute(actorId, input);
      c.header("Cache-Control", "private, no-store");
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
