import * as pgCore from "drizzle-orm/pg-core";
import { isNotNull, sql } from "drizzle-orm";
import { fields } from "./fields";

export const moduleName = "rc";
export const table = "action";
export const operationVariant = "operation";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(table, { ...fields }, (table) => [
  pgCore.check(
    "rc_action_expiry_required",
    sql`${table.expiresAt} IS NOT NULL OR ${table.variant} = 'operation'`,
  ),
  pgCore
    .index("rc_action_expires_at_idx")
    .on(table.expiresAt)
    .where(isNotNull(table.expiresAt)),
]);
