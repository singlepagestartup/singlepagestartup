import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  type IReadProjection,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { and, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import { Table } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import type { IWalletPurchaseTerms } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  acceptedPurchaseProjection(alias: string) {
    return this.scopedProjection(alias, undefined, true, this.readScope, {
      id: Table.id,
      purchaseSnapshot: Table.purchaseSnapshot,
      walletPurchaseTerms: Table.walletPurchaseTerms,
    }) as unknown as IReadProjection<
      Pick<
        typeof Table.$inferSelect,
        "id" | "purchaseSnapshot" | "walletPurchaseTerms"
      >
    >;
  }

  checkoutProjection(alias: string) {
    return this.scopedProjection(alias, undefined, false, this.readScope, {
      id: Table.id,
      variant: Table.variant,
      orderId: Table.orderId,
      billingModulePaymentIntentId: Table.billingModulePaymentIntentId,
      walletPurchaseTerms: Table.walletPurchaseTerms,
    }) as unknown as IReadProjection<
      Pick<
        typeof Table.$inferSelect,
        | "id"
        | "variant"
        | "orderId"
        | "billingModulePaymentIntentId"
        | "walletPurchaseTerms"
      >
    >;
  }

  async hasOrderPayments(orderId: string, includeUnpaid = false) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "orderId", method: "eq", value: orderId }],
    });
    const [record] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          eq(Table.orderId, orderId),
          includeUnpaid
            ? undefined
            : or(
                isNotNull(Table.walletPurchaseTerms),
                isNotNull(Table.depositCreditedAt),
              ),
        ),
      )
      .limit(1);
    return Boolean(record);
  }

  private checkPublicQuery(
    props?: Parameters<DatabaseRepository<typeof Table>["find"]>[0],
  ) {
    const clauses = [
      ...(props?.params?.filters?.and ?? []),
      ...(props?.params?.filters?.or ?? []),
      ...(props?.params?.orderBy?.and ?? []),
    ];
    if (
      clauses.some(
        (clause) =>
          clause.column?.trim().split("->>")[0] === "walletPurchaseTerms",
      )
    ) {
      throw new Error(
        "Validation error. Unknown public payment relation column",
      );
    }
  }

  override find(
    props?: Parameters<DatabaseRepository<typeof Table>["find"]>[0],
  ) {
    this.checkPublicQuery(props);
    return super.find(props);
  }

  override count(
    props?: Parameters<DatabaseRepository<typeof Table>["count"]>[0],
  ) {
    this.checkPublicQuery(props);
    return super.count(props);
  }

  async insertWalletCheckout(
    orderId: string,
    paymentIntentId: string,
    terms: IWalletPurchaseTerms,
  ) {
    const [payment] = await this.db
      .insert(Table)
      .values({
        orderId,
        billingModulePaymentIntentId: paymentIntentId,
        variant: "wallet-checkout",
        walletPurchaseTerms: terms,
      })
      .returning({ id: Table.id });
    return payment.id;
  }

  async clearWalletCheckout(canceled: ReturnType<typeof sql>) {
    const rows = await this.db
      .update(Table)
      .set({ walletPurchaseTerms: null })
      .where(
        and(
          activeRecord(Table),
          eq(Table.variant, "wallet-checkout"),
          inArray(Table.billingModulePaymentIntentId, canceled),
        ),
      )
      .returning({ id: Table.id });
    const ids = rows.map((row) => row.id);
    return ids;
  }
  // Lock and protect server-managed allocations even if they are archived.
  async lockAllocation(id: string) {
    await this.trackRead({ and: [{ column: "id", method: "eq", value: id }] });
    await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(eq(Table.id, id))
      .for("update");
  }

  async isWalletCheckoutLink(id: string) {
    await this.trackRead({ and: [{ column: "id", method: "eq", value: id }] });
    const [link] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(and(eq(Table.id, id), eq(Table.variant, "wallet-checkout")));
    return Boolean(link);
  }
}
