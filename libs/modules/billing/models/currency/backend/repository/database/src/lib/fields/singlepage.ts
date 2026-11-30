import { randomWordsGenerator } from "@sps/shared-utils";
import * as pgCore from "drizzle-orm/pg-core";

export interface IRateFetchCheckpoint {
  provider: string;
  quoteCurrencyId: string;
  through: string;
  pendingThrough?: string;
}

export const fields = {
  id: pgCore.uuid("id").primaryKey().defaultRandom(),
  createdAt: pgCore.timestamp("created_at").notNull().defaultNow(),
  updatedAt: pgCore.timestamp("updated_at").notNull().defaultNow(),
  variant: pgCore.text("variant").notNull().default("default"),
  isDefault: pgCore.boolean("is_default").notNull().default(false),
  minorUnitDigits: pgCore.integer("minor_unit_digits"),
  rateFetchEnabled: pgCore
    .boolean("rate_fetch_enabled")
    .notNull()
    .default(false),
  rateFetchIntervalSeconds: pgCore
    .integer("rate_fetch_interval_seconds")
    .notNull()
    .default(86400),
  rateProvider: pgCore.text("rate_provider"),
  rateQuoteCurrencyId: pgCore.uuid("rate_quote_currency_id"),
  rateFetchCheckpoint: pgCore
    .jsonb("rate_fetch_checkpoint")
    .$type<IRateFetchCheckpoint>(),
  symbol: pgCore.text("symbol").notNull(),
  title: pgCore.text("title").notNull(),
  adminTitle: pgCore
    .text("admin_title")
    .notNull()
    .$defaultFn(() => randomWordsGenerator({ type: "title" })),
  slug: pgCore
    .text("slug")
    .notNull()
    .unique()
    .$defaultFn(() => randomWordsGenerator({ type: "slug" })),
};
