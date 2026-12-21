import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const bankQuoteConfirmationVariant = "bank-quote-confirmation";
export const allocationVariants = [
  "purchase",
  "refund",
  "work-expense",
  "payout",
] as const;
export const moduleName = "sps_ee";
export const table = "order_transaction";
export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    ...fields,
  },
  (t) => [
    pg.index("sps_ee_order_transaction_order").on(t.orderId),
    pg.index("sps_ee_order_transaction_receipt").on(t.transactionId),
  ],
);
