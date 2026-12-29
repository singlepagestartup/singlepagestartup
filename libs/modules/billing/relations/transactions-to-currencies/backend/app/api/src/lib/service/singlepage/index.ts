import type { Repository } from "../../repository";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/relations/transactions-to-currencies/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  declare repository: Repository;
  journalLinks(ids: string[]) {
    return this.repository.journalLinks(ids);
  }
  denominateEntry(
    transactionId: string,
    currencyId: string,
    precision: number,
  ) {
    return this.repository.insertJournalLink({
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
