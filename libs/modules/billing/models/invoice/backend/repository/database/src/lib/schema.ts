import { sql } from "drizzle-orm";
import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_bg";
export const table = "invoice";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(table, { ...fields }, (invoice) => [
  pgCore
    .uniqueIndex("sps_bg_wallet_invoice_receipt")
    .on(invoice.providerId)
    .where(sql`${invoice.provider} = 'wallet'`),
]);
