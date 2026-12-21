import { inject, injectable } from "inversify";
import { DI, RESTController, FindByIdHandler } from "@sps/shared-backend-api";
import type { Context, Next } from "hono";
import type { ITransactionDetails } from "@sps/billing/models/transaction/sdk/model";
import { Service } from "../../service";

// Posting and settlement run through the authorized business operation.
@injectable()
export class Controller extends RESTController<ITransactionDetails> {
  constructor(@inject(DI.IService) private readonly transaction: Service) {
    super(transaction);
    this.bindHttpRoutes([
      { method: "GET", path: "/receipts/:uuid", handler: this.receipt },
      ...this.httpRoutes,
    ]);
  }

  private receipt(context: Context, next: Next) {
    return new FindByIdHandler<Context, ITransactionDetails>(
      this.transaction,
    ).execute(context, next);
  }
}
