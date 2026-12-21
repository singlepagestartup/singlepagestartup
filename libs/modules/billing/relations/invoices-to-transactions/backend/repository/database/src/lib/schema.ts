import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_bg";
export const table = "invoice_transaction";

export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    ...fields,
  },
  (t) => [
    pg.index("sps_bg_invoice_transaction_transaction").on(t.transactionId),
    pg.index("sps_bg_invoice_transaction_invoice").on(t.invoiceId),
  ],
);
