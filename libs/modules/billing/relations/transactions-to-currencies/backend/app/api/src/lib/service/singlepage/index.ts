import { eq } from "drizzle-orm";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/relations/transactions-to-currencies/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  ledgerProjection(alias: string) {
    return this.selectProjection(alias, undefined, true);
  }

  async currencyHasPostings(currencyId: string) {
    const links = this.ledgerProjection("currency_postings");
    await links.track({
      and: [{ column: "currencyId", method: "eq", value: currencyId }],
    });
    const [posting] = await this.readQueries
      .select({ id: links.records.id })
      .from(links.records)
      .where(eq(links.records.currencyId, currencyId))
      .limit(1);
    return Boolean(posting);
  }
  protected override async beforeLifecycleChange() {
    throw new Error(
      "Conflict error. Financial ledger entries cannot be removed or restored",
    );
  }
}
