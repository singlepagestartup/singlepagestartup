import type { Repository } from "../../repository";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/relations/transactions-to-transactions/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  declare repository: Repository;
  private assertOrdinaryWrite(data: Record<string, unknown>) {
    if (data.variant === "origin" || data.variant === "fulfilment")
      throw new Error("Permission error. Use a transaction entry operation");
  }
  protected override async insert(data: Record<string, unknown>) {
    this.assertOrdinaryWrite(data);
    return super.insert(data);
  }
  override async update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect>;
  }) {
    this.assertOrdinaryWrite(props.data);
    return super.update(props);
  }

  entryLinks(ids: string[]) {
    return this.repository.entryLinks(ids);
  }
  recordOrigin(sourceTransactionId: string, targetTransactionId: string) {
    return this.repository.insertEntryLink({
      sourceTransactionId,
      targetTransactionId,
      variant: "origin",
    });
  }
  fulfil(
    sourceTransactionId: string,
    targetTransactionId: string,
    allocatedAmount: string,
  ) {
    return this.repository.insertEntryLink({
      sourceTransactionId,
      targetTransactionId,
      allocatedAmount,
      variant: "fulfilment",
    });
  }

  ledgerProjection(alias: string) {
    return this.selectProjection(alias, undefined, true);
  }

  protected override async beforeLifecycleChange() {
    throw new Error(
      "Conflict error. Financial ledger entries cannot be removed or restored",
    );
  }
}
