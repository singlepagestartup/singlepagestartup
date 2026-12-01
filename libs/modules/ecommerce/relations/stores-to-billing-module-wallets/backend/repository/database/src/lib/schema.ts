import * as pg from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database";
import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";

export const roles = [
  "servicing",
  "revenue",
  "work-funding",
  "commission",
  "exchange",
  "bank-settlement",
] as const;
export type TWalletRole = (typeof roles)[number];
export const moduleName = "sps_ee";
export const table = "store_wallet";
export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    id: pg.uuid("id").defaultRandom().primaryKey(),
    createdAt: pg.timestamp("created_at").defaultNow().notNull(),
    updatedAt: pg.timestamp("updated_at").defaultNow().notNull(),
    variant: pg.text("variant").default("default").notNull(),
    orderIndex: pg.integer("order_index").default(0).notNull(),
    className: pg.text("class_name"),
    storeId: pg
      .uuid("store_id")
      .notNull()
      .references(() => Store.id, { onDelete: "restrict" }),
    walletId: pg
      .uuid("wallet_id")
      .notNull()
      .references(() => Wallet.id, { onDelete: "restrict" }),
    // The principal enrolled for this assignment period.
    ownerId: pg.uuid("owner_id").notNull(),
    role: pg.text("role", { enum: roles }).notNull(),
    // A Store chooses its settlement account independently for each role and currency.
    currencyId: pg
      .uuid("currency_id")
      .references(() => Currency.id, { onDelete: "restrict" }),
    startsAt: pg
      .timestamp("starts_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    endsAt: pg.timestamp("ends_at", { withTimezone: true }),
  },
  (t) => [
    pg
      .uniqueIndex("sps_ee_servicing_wallet_active")
      .on(t.walletId)
      .where(sql`${t.role}='servicing' and ${t.endsAt} is null`),
    pg
      .uniqueIndex("sps_ee_store_wallet_role_active")
      .on(t.storeId, t.role, t.currencyId)
      .where(sql`${t.role}<>'servicing' and ${t.endsAt} is null`),
    pg.check(
      "sps_ee_store_wallet_currency",
      sql`(${t.role}='servicing') = (${t.currencyId} is null)`,
    ),
  ],
);
