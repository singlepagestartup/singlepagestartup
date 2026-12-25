import * as pgCore from "drizzle-orm/pg-core";
import { randomWordsGenerator } from "@sps/shared-utils";

import type { IBankFee } from "@sps/ecommerce/relations/stores-to-products/sdk/model/src/lib/bank";

export interface IBankPrice {
  sku: string;
  bid?: string;
  ask?: string;
  fees: IBankFee[];
  quoteSeconds: number;
  validUntil?: string;
}

export const fields = {
  id: pgCore.uuid("id").primaryKey().defaultRandom(),
  createdAt: pgCore.timestamp("created_at").notNull().defaultNow(),
  updatedAt: pgCore.timestamp("updated_at").notNull().defaultNow(),
  variant: pgCore.text("variant").notNull().default("default"),
  bankPrice: pgCore.jsonb("bank_price").$type<IBankPrice>(),
  number: pgCore.numeric("number"),
  boolean: pgCore.boolean("boolean"),
  date: pgCore.timestamp("date"),
  datetime: pgCore.timestamp("datetime"),
  formula: pgCore.text("formula"),
  string: pgCore
    .jsonb("string")
    .$type<{ [key: string]: string | undefined }>()
    .default({}),
  adminTitle: pgCore
    .text("admin_title")
    .notNull()
    .$defaultFn(() => randomWordsGenerator({ type: "title" })),
  slug: pgCore
    .text("slug")
    .notNull()
    .unique()
    .$defaultFn(() => randomWordsGenerator({ type: "slug" })),
  deletedAt: pgCore.timestamp("deleted_at", {
    withTimezone: true,
    precision: 3,
  }),
};
