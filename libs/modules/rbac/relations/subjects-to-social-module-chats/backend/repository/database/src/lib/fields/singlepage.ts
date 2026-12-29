import * as pgCore from "drizzle-orm/pg-core";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as SocialModuleChat } from "@sps/social/models/chat/backend/repository/database";

export const fields = {
  id: pgCore.uuid("id").primaryKey().defaultRandom(),
  createdAt: pgCore.timestamp("created_at").notNull().defaultNow(),
  updatedAt: pgCore.timestamp("updated_at").notNull().defaultNow(),
  variant: pgCore.text("variant").notNull().default("default"),
  orderIndex: pgCore.integer("order_index").notNull().default(0),
  className: pgCore.text("class_name"),
  subjectId: pgCore
    .uuid("subject_id")
    .notNull()
    .references(() => Subject.id, { onDelete: "cascade" }),
  socialModuleChatId: pgCore
    .uuid("social_chat_id")
    .notNull()
    .references(() => SocialModuleChat.id, { onDelete: "cascade" }),
  deletedAt: pgCore.timestamp("deleted_at", {
    withTimezone: true,
    precision: 3,
  }),
};
