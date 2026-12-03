import * as pg from "drizzle-orm/pg-core";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as Line } from "@sps/ecommerce/relations/orders-to-products/backend/repository/database";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";

export const bankQuoteConfirmationVariant = "bank-quote-confirmation";
export const allocationVariants = [
  "purchase",
  "refund",
  "work-expense",
  "payout",
  "exchange-debit",
  "exchange-credit",
  "service-fee",
  "fee-refund",
] as const;
export const moduleName = "sps_ee";
export const table = "order_transaction";
export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    id: pg.uuid("id").defaultRandom().primaryKey(),
    createdAt: pg.timestamp("created_at").defaultNow().notNull(),
    updatedAt: pg.timestamp("updated_at").defaultNow().notNull(),
    variant: pg.text("variant").default("default").notNull(),
    orderIndex: pg.integer("order_index").default(0).notNull(),
    className: pg.text("class_name"),
    orderId: pg
      .uuid("order_id")
      .notNull()
      .references(() => Order.id, { onDelete: "restrict" }),
    orderLineId: pg
      .uuid("order_line_id")
      .references(() => Line.id, { onDelete: "restrict" }),
    transactionId: pg
      .uuid("transaction_id")
      .notNull()
      .references(() => Transaction.id, { onDelete: "restrict" }),
    amount: pg.numeric("amount", { precision: 44, scale: 18 }),
    chargeId: pg.text("charge_id"),
    originalAllocationId: pg
      .uuid("original_allocation_id")
      .references((): pg.AnyPgColumn => Table.id, { onDelete: "restrict" }),
  },
  (t) => [
    pg.index("sps_ee_order_transaction_order").on(t.orderId),
    pg.index("sps_ee_order_transaction_receipt").on(t.transactionId),
  ],
);
