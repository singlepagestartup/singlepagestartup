import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export type {
  IProviderWork,
  IWorkFundingSnapshot,
  IWorkFundingSource,
} from "./fields/singlepage";

export const moduleName = "sps_rc";
export const table = "subject_transaction";
export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    ...fields,
  },
  (t) => [
    pg.index("rc_work_operation_key").on(t.operationKey),
    pg.index("rc_transaction_subjects").on(t.transactionId, t.variant),
  ],
);
