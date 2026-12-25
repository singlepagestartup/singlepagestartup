import * as pgCore from "drizzle-orm/pg-core";
import { Table as Channel } from "@sps/broadcast/models/channel/backend/repository/database";
import { Table as Message } from "@sps/broadcast/models/message/backend/repository/database";

export const fields = {
  id: pgCore.uuid("id").primaryKey().defaultRandom(),
  createdAt: pgCore.timestamp("created_at").notNull().defaultNow(),
  updatedAt: pgCore.timestamp("updated_at").notNull().defaultNow(),
  variant: pgCore.text("variant").notNull().default("default"),
  orderIndex: pgCore.integer("order_index").notNull().default(0),
  className: pgCore.text("class_name"),
  feedVisible: pgCore.boolean("feed_visible").notNull().default(true),
  deliveryKey: pgCore.text("delivery_key"),
  receipt: pgCore.text("receipt"),
  claimedAt: pgCore.timestamp("claimed_at", { withTimezone: true }),
  startedAt: pgCore.timestamp("started_at", { withTimezone: true }),
  leaseUntil: pgCore.timestamp("lease_until", { withTimezone: true }),
  finishedAt: pgCore.timestamp("finished_at", { withTimezone: true }),
  channelId: pgCore
    .uuid("cl_id")
    .notNull()
    .references(() => Channel.id, { onDelete: "cascade" }),
  messageId: pgCore
    .uuid("me_id")
    .notNull()
    .references(() => Message.id, { onDelete: "cascade" }),
  deletedAt: pgCore.timestamp("deleted_at", {
    withTimezone: true,
    precision: 3,
  }),
};
