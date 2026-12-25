import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/relations/invoices-to-transactions/backend/repository/database";

import type { Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  protected override async beforeLifecycleChange() {
    throw new Error(
      "Conflict error. Financial ledger entries cannot be removed or restored",
    );
  }

  declare repository: Repository;

  async payment(invoiceId: string) {
    const links = await this.find({
      params: {
        filters: {
          and: [
            { column: "invoiceId", method: "eq", value: invoiceId },
            { column: "variant", method: "eq", value: "payment" },
          ],
        },
      },
    });
    if (links.length > 1) {
      throw new Error(
        "Conflict error. Invoice has multiple payment transactions",
      );
    }
    return links[0];
  }

  creditedAmount(invoiceId: string) {
    return this.repository.creditedAmount(invoiceId);
  }
}
