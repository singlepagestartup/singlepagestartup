import * as pg from "drizzle-orm/pg-core";
import { Table as Message } from "@sps/social/models/message/backend/repository/database/src/lib/schema";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database/src/lib/schema";
import { fields } from "./fields";

export const moduleName = "sps_rc";
export const table = "execution_message";
export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    ...fields,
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
