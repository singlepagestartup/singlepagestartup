import type { Repository } from "../../repository";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/relations/transactions-to-currencies/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  declare repository: Repository;
  entryLinks(ids: string[]) {
    return this.repository.entryLinks(ids);
  }
  denominateEntry(
    transactionId: string,
    currencyId: string,
    precision: number,
  ) {
    return this.repository.insertEntryLink({
      transactionId,
      currencyId,
      precision,
      variant: "denomination",
    });
  }

  ledgerProjection(alias: string) {
    return this.selectProjection(alias, undefined, true);
  }

  async currencyHasPostings(currencyId: string) {
    return this.hasStoredLink("currencyId", currencyId);
  }
  protected override async beforeLifecycleChange() {
    throw new Error(
      "Conflict error. Financial ledger entries cannot be removed or restored",
    );
  }
}
