import { randomWordsGenerator } from "@sps/shared-utils";
import * as pgCore from "drizzle-orm/pg-core";

export const fields = {
  id: pgCore.uuid("id").primaryKey().defaultRandom().notNull(),
  createdAt: pgCore.timestamp("created_at").notNull().defaultNow(),
  updatedAt: pgCore.timestamp("updated_at").notNull().defaultNow(),
  variant: pgCore.text("variant").notNull().default("default"),
  slug: pgCore
    .text("slug")
    .notNull()
    .unique()
    .$defaultFn(() => randomWordsGenerator({ type: "slug" })),
  /**
   * Revocation mark written by logout. A token of this subject signed in or
   * before the second of this instant is refused; tokens signed later are
   * not. Empty until the subject logs out for the first time.
   */
  tokensValidAfter: pgCore.timestamp("tokens_valid_after", { mode: "date" }),
  agentServicesSelections: pgCore
    .jsonb("agent_services_selections")
    .$type<Partial<Record<`${string}/${"web" | "telegram"}`, string>>>()
    .notNull()
    .default({}),
  socialThreadReadsSince: pgCore
    .timestamp("social_thread_reads_since")
    .notNull()
    .defaultNow(),
  socialThreadReadCursors: pgCore
    .jsonb("social_thread_read_cursors")
    .$type<Record<string, { createdAt: string; messageId: string }>>()
    .notNull()
    .default({}),
  deletedAt: pgCore.timestamp("deleted_at", {
    withTimezone: true,
    precision: 3,
  }),
};
