import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-crm-module-tasks-to-stages/backend/repository/database";

import { and, eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Table as BudgetWallet } from "@sps/crm/relations/tasks-to-stages-to-billing-module-wallets/backend/repository/database";
import { Table as BudgetAssignment } from "@sps/crm/relations/tasks-to-stages-to-ecommerce-module-stores-to-billing-module-wallets/backend/repository/database";
import { Table as StoreWallet } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async budgets(eventIds: string[]) {
    for (const table of [BudgetWallet, BudgetAssignment, StoreWallet])
      await trackRepositoryRead(table, this.db);
    const bank = alias(StoreWallet, "approved_bank");
    const servicing = alias(BudgetAssignment, "approved_servicing");
    return this.db
      .select({
        eventId: BudgetWallet.taskToStageId,
        payerWalletId: BudgetWallet.billingModuleWalletId,
        recipientWalletId: StoreWallet.walletId,
        revenueAssignmentId: StoreWallet.id,
        bankStoreId: bank.storeId,
      })
      .from(BudgetWallet)
      .innerJoin(
        BudgetAssignment,
        and(
          eq(BudgetAssignment.taskToStageId, BudgetWallet.taskToStageId),
          eq(BudgetAssignment.variant, "budget-revenue"),
        ),
      )
      .innerJoin(
        StoreWallet,
        eq(StoreWallet.id, BudgetAssignment.storesToBillingModuleWalletsId),
      )
      .innerJoin(
        servicing,
        and(
          eq(servicing.taskToStageId, BudgetWallet.taskToStageId),
          eq(servicing.variant, "budget-servicing"),
        ),
      )
      .innerJoin(
        bank,
        and(
          eq(bank.id, servicing.storesToBillingModuleWalletsId),
          eq(bank.walletId, StoreWallet.walletId),
        ),
      )
      .where(
        and(
          inArray(BudgetWallet.taskToStageId, eventIds),
          eq(BudgetWallet.variant, "budget-payer"),
        ),
      );
  }
}
