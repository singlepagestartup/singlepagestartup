import type { Context } from "hono";
import { recordOrderWorkExpenseSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Service as RecordOrderWorkExpense } from "../../../../../../../../service/singlepage/ecommerce-module/store/id/order/id/work-expense/create";
import {
  readWalletInput,
  walletRequestError,
} from "../../../../../../billing-module/wallet/input";

export class Handler {
  constructor(private readonly operation: RecordOrderWorkExpense) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, input } = await readWalletInput(
        c,
        recordOrderWorkExpenseSchema,
      );
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      throw walletRequestError(error);
    }
  }
}
