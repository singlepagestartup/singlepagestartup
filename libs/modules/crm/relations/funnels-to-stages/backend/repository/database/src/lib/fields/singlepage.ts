import * as pgCore from "drizzle-orm/pg-core";
import { Table as Funnel } from "@sps/crm/models/funnel/backend/repository/database/src/lib/schema";
import { Table as Stage } from "@sps/crm/models/stage/backend/repository/database/src/lib/schema";

export const fields = {
  id: pgCore.uuid("id").primaryKey().defaultRandom(),
  createdAt: pgCore
    .timestamp("created_at", { precision: 3 })
    .notNull()
    .defaultNow(),
  funnelId: pgCore
    .uuid("funnel_id")
    .notNull()
    .references(() => Funnel.id, { onDelete: "restrict" }),
  stageId: pgCore
    .uuid("stage_id")
    .notNull()
    .references(() => Stage.id, { onDelete: "restrict" }),
  position: pgCore.integer("position").notNull(),
  deletedAt: pgCore.timestamp("deleted_at", {
    withTimezone: true,
    precision: 3,
  }),
};
