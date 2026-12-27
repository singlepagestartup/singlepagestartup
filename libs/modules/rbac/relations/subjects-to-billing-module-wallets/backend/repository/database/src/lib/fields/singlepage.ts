import * as pg from "drizzle-orm/pg-core";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database";

export const fields = {
  id: pg.uuid("id").primaryKey().defaultRandom(),
  createdAt: pg.timestamp("created_at").defaultNow().notNull(),
  updatedAt: pg.timestamp("updated_at").defaultNow().notNull(),
  variant: pg.text("variant").default("default").notNull(),
  title: pg.text("title"),
  workPayout: pg.boolean("work_payout").default(false).notNull(),
  subjectId: pg
    .uuid("subject_id")
    .notNull()
    .references(() => Subject.id, { onDelete: "restrict" }),
  billingModuleWalletId: pg
    .uuid("wallet_id")
    .notNull()
    .unique()
    .references(() => Wallet.id),
  deletedAt: pg.timestamp("deleted_at", { withTimezone: true, precision: 3 }),
};
