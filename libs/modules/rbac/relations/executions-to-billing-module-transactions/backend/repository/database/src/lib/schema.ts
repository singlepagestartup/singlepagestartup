import * as pg from "drizzle-orm/pg-core";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database/src/lib/schema";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database/src/lib/schema";
import { fields } from "./fields";

export const moduleName = "sps_rc";
export const table = "execution_transaction";
export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    ...fields,
  },
  (t) => [
    pg
      .foreignKey({
        name: "rc_execution_transaction_execution_fk",
        columns: [t.executionId],
        foreignColumns: [Execution.id],
      })
      .onDelete("cascade"),
    pg
      .foreignKey({
        name: "rc_execution_transaction_billing_fk",
        columns: [t.billingModuleTransactionId],
        foreignColumns: [Transaction.id],
      })
      .onDelete("restrict"),
    pg.index("rc_execution_transactions").on(t.executionId, t.variant),
    pg
      .index("rc_transaction_executions")
      .on(t.billingModuleTransactionId, t.variant),
  ],
);
