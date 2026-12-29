import * as pg from "drizzle-orm/pg-core";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database";
import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database";

export const fields = {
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
  startsAt: pg
    .timestamp("starts_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  endsAt: pg.timestamp("ends_at", { withTimezone: true }),
  deletedAt: pg.timestamp("deleted_at", { withTimezone: true, precision: 3 }),
};
