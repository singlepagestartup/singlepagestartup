import * as pg from "drizzle-orm/pg-core";
import { Table as Message } from "@sps/social/models/message/backend/repository/database/src/lib/schema";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database/src/lib/schema";

export const moduleName = "sps_rc";
export const table = "execution_message";
export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    id: pg.uuid("id").primaryKey().defaultRandom(),
    createdAt: pg
      .timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: pg
      .timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    executionId: pg.uuid("execution_id").notNull(),
    socialModuleMessageId: pg.uuid("social_module_message_id").notNull(),
    variant: pg.text("variant").notNull().default("default"),
  },
  (t) => [
    pg
      .foreignKey({
        name: "rc_execution_message_execution_fk",
        columns: [t.executionId],
        foreignColumns: [Execution.id],
      })
      .onDelete("cascade"),
    pg
      .foreignKey({
        name: "rc_execution_message_social_fk",
        columns: [t.socialModuleMessageId],
        foreignColumns: [Message.id],
      })
      .onDelete("cascade"),
    pg
      .index("rc_execution_messages")
      .on(t.executionId, t.variant, t.socialModuleMessageId),
    pg.index("rc_message_executions").on(t.socialModuleMessageId, t.variant),
  ],
);
