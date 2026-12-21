import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import type { ITransactionDetails } from "@sps/billing/models/transaction/sdk/model";
import { Service } from "../../service";

// Posting and settlement run through the authorized business operation.
@injectable()
export class Controller extends RESTController<ITransactionDetails> {
  constructor(@inject(DI.IService) transaction: Service) {
    super(transaction);
    this.bindHttpRoutes(
      this.administrativeHttpRoutes(
        [
          {
            method: "GET",
            path: "/receipts/:uuid",
            handler: this.findById,
            administratorOnly: true,
          },
        ],
        transaction.administrativeRecords(),
        true,
      ),
    );
  }
}
