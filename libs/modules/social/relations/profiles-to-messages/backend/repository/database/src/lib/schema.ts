import { sql } from "drizzle-orm";
import * as pgCore from "drizzle-orm/pg-core";
import { Table as Message } from "@sps/social/models/message/backend/repository/database";
import { Table as Profile } from "@sps/social/models/profile/backend/repository/database";

export const moduleName = "sl";
export const table = "ps_to_ms_b03";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    id: pgCore.uuid("id").primaryKey().defaultRandom(),
    createdAt: pgCore.timestamp("created_at").notNull().defaultNow(),
    updatedAt: pgCore.timestamp("updated_at").notNull().defaultNow(),
    variant: pgCore.text("variant").notNull().default("default"),
    orderIndex: pgCore.integer("order_index").notNull().default(0),
    className: pgCore.text("class_name"),
    profileId: pgCore
      .uuid("pe_id")
      .notNull()
      .references(() => Profile.id, { onDelete: "cascade" }),
    messageId: pgCore
      .uuid("me_id")
      .notNull()
      .references(() => Message.id, { onDelete: "cascade" }),
    isRead: pgCore.boolean("is_read").notNull().default(false),
  },
  (row) => [
    pgCore
      .uniqueIndex("sl_profile_message_read_unique")
      .on(row.profileId, row.messageId)
      .where(sql`${row.variant} = 'read'`),
    pgCore.check(
      "sl_profile_message_read_variant",
      sql`${row.isRead} = (${row.variant} = 'read')`,
    ),
  ],
);
