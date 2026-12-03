import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/tasks-to-stages-to-ecommerce-module-stores-to-billing-module-wallets/backend/repository/database";

import { and, eq, isNull } from "drizzle-orm";
import { Table as StoreWallet } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database";
import type { ITaskEventDetail } from "@sps/crm/relations/tasks-to-stages/sdk/model/src/lib/workflow";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async attachBudget(
    id: string,
    budget: NonNullable<ITaskEventDetail["budgetWallets"]>,
  ) {
    const [revenue] = await this.db
      .select({ id: StoreWallet.id })
      .from(StoreWallet)
      .where(
        and(
          eq(StoreWallet.id, budget.revenueAssignmentId),
          eq(StoreWallet.walletId, budget.recipientWalletId),
          eq(StoreWallet.variant, "revenue"),
          isNull(StoreWallet.endsAt),
        ),
      );
    const [bank] = await this.db
      .select({ id: StoreWallet.id })
      .from(StoreWallet)
      .where(
        and(
          eq(StoreWallet.storeId, budget.bankStoreId),
          eq(StoreWallet.walletId, budget.recipientWalletId),
          eq(StoreWallet.variant, "servicing"),
          isNull(StoreWallet.endsAt),
        ),
      );
    if (!revenue || !bank)
      throw new Error(
        "Conflict error. The approved store account assignments have changed",
      );
    await this.db.insert(Table).values([
      {
        taskToStageId: id,
        storesToBillingModuleWalletsId: revenue.id,
        variant: "budget-revenue",
      },
      {
        taskToStageId: id,
        storesToBillingModuleWalletsId: bank.id,
        variant: "budget-servicing",
      },
    ]);
  }
}
