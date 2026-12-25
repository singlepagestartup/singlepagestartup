import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  consistencyContext,
  withConsistencyDatabase,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { Table } from "@sps/billing/models/payment-intent/backend/repository/database";
@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (record.checkoutProvider === "wallet") {
      throw new Error(
        "Permission error. Wallet Payment Intents are server managed",
      );
    }
    if (
      record.status === "succeeded" ||
      record.checkoutDispatchState === "dispatching"
    ) {
      throw new Error(
        "Conflict error. A settled or pending payment cannot be removed",
      );
    }
  }

  async walletAmount(id: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [row] = await this.db
      .select({ amount: sql<string>`${Table.amount}::text` })
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, id)));
    return row?.amount;
  }

  async insertWalletPayment(props: {
    amount: string;
    currencyId: string;
    interval?: string;
    subscriptionSnapshot?: Record<string, unknown>;
  }) {
    const [intent] = await this.db
      .insert(Table)
      .values({
        amount: sql`${props.amount}::numeric`,
        type: "one_off",
        interval: props.interval,
        ...(props.interval &&
          props.subscriptionSnapshot && {
            checkoutMetadata: {
              walletSubscription: props.subscriptionSnapshot,
            },
          }),
        status: "requires_confirmation",
        checkoutProvider: "wallet",
        checkoutCurrencyId: props.currencyId,
      })
      .returning();
    return intent;
  }

  withPaymentIntentLock<T>(
    id: string,
    operation: () => Promise<T>,
  ): Promise<T> {
    return this.withPaymentIntentLocks([id], operation);
  }

  withPaymentIntentLocks<T>(
    ids: string[],
    operation: () => Promise<T>,
  ): Promise<T> {
    const orderedIds = [...new Set(ids)].sort();
    if (!orderedIds.length) {
      throw new Error("Validation error. Payment intent is required");
    }
    const run = async () => {
      await trackRepositoryRead(Table, this.db, {
        and: [{ column: "id", method: "inArray", value: orderedIds }],
      });
      await this.db
        .select({ id: Table.id })
        .from(Table)
        .where(and(activeRecord(Table), inArray(Table.id, orderedIds)))
        .orderBy(asc(Table.id))
        .for("update");
      return operation();
    };
    if (consistencyContext.getStore()?.database) {
      return run();
    }
    return this.db.transaction((tx) => withConsistencyDatabase(tx, run));
  }
}
