import * as pgCore from "drizzle-orm/pg-core";
import { Table as Funnel } from "@sps/crm/models/funnel/backend/repository/database/src/lib/schema";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database/src/lib/schema";

export const fields = {
  id: pgCore.uuid("id").primaryKey().defaultRandom(),
  createdAt: pgCore
    .timestamp("created_at", { precision: 3 })
    .notNull()
    .defaultNow(),
  slug: pgCore.text("slug").notNull(),
  funnelId: pgCore
    .uuid("funnel_id")
    .notNull()
    .references(() => Funnel.id, { onDelete: "restrict" }),
  storeId: pgCore
    .uuid("store_id")
    .notNull()
    .references(() => Store.id, { onDelete: "restrict" }),
  deletedAt: pgCore.timestamp("deleted_at", {
    withTimezone: true,
    precision: 3,
  }),
};
