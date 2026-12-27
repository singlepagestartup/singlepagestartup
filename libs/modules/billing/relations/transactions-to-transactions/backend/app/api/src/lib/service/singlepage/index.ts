import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/relations/transactions-to-transactions/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  protected override async beforeLifecycleChange() {
    throw new Error(
      "Conflict error. Financial ledger entries cannot be removed or restored",
    );
  }
}
