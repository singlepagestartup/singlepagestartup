import { Table as Observation } from "@sps/billing/relations/currencies-to-currencies/backend/repository/database";
import { Table as Pair } from "@sps/billing/relations/currency-pairs/backend/repository/database";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";
import { sql } from "drizzle-orm";
import * as pgCore from "drizzle-orm/pg-core";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database";
import { Table as Product } from "@sps/ecommerce/models/product/backend/repository/database";

export interface IOfferSettings {
  requiresResultAcceptance?: boolean;
  closedForNewOrders?: boolean;
  fullTextDraftPreview?: true;
  initialGrant?: boolean;
  initialGrantLegacyHistory?: boolean;
  standalone?: boolean;
  requiredDelivery?: boolean;
  receiptMethod?: "shipping" | "pickup" | "electronic";
  regionIds?: string[];
  origin?: { latitude: number; longitude: number };
  routeProfile?: "drive" | "truck" | "bicycle";
  quoteMinutes?: number;
  packages?: Array<{
    count: number;
    length_cm?: string;
    width_cm?: string;
    height_cm?: string;
    weight_kg?: string;
  }>;
}

export const moduleName = "sps_ee";
export const table = "ss_to_ps_vn7";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(table, {
  id: pgCore.uuid("id").primaryKey().defaultRandom(),
  createdAt: pgCore.timestamp("created_at").notNull().defaultNow(),
  updatedAt: pgCore.timestamp("updated_at").notNull().defaultNow(),
  variant: pgCore.text("variant").notNull().default("default"),
  orderIndex: pgCore.integer("order_index").notNull().default(0),
  className: pgCore.text("class_name"),
  configurationKey: pgCore.text("configuration_key").notNull().default(""),
  settings: pgCore
    .jsonb("settings")
    .$type<IOfferSettings>()
    .notNull()
    .default({}),
  sku: pgCore.text("sku").notNull().unique(),
  storeId: pgCore
    .uuid("se_id")
    .notNull()
    .references(() => Store.id, { onDelete: "cascade" }),
  productId: pgCore
    .uuid("pt_id")
    .notNull()
    .references(() => Product.id, { onDelete: "cascade" }),
});

export const BankVersion = pgTable(
  "bank_offer_version",
  {
    id: pgCore.uuid("id").primaryKey().defaultRandom(),
    storeId: pgCore
      .uuid("store_id")
      .notNull()
      .references(() => Store.id, { onDelete: "restrict" }),
    offerId: pgCore
      .uuid("offer_id")
      .notNull()
      .references(() => Table.id, { onDelete: "restrict" }),
    sku: pgCore.text("sku").notNull(),
    pairId: pgCore
      .uuid("pair_id")
      .references(() => Pair.id, { onDelete: "restrict" }),
    baseCurrencyId: pgCore
      .uuid("base_currency_id")
      .notNull()
      .references(() => Currency.id, { onDelete: "restrict" }),
    quoteCurrencyId: pgCore
      .uuid("quote_currency_id")
      .notNull()
      .references(() => Currency.id, { onDelete: "restrict" }),
    bid: pgCore.numeric("bid"),
    ask: pgCore.numeric("ask"),
    fees: pgCore
      .jsonb("fees")
      .$type<
        import("@sps/ecommerce/relations/stores-to-products/sdk/model/src/lib/bank").IBankFee[]
      >()
      .notNull(),
    quoteSeconds: pgCore.integer("quote_seconds").notNull(),
    actorId: pgCore.uuid("actor_id").notNull(),
    sourceObservationId: pgCore
      .uuid("source_observation_id")
      .references(() => Observation.id, { onDelete: "restrict" }),
    validUntil: pgCore.timestamp("valid_until", { withTimezone: true }),
    startsAt: pgCore
      .timestamp("starts_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    endsAt: pgCore.timestamp("ends_at", { withTimezone: true }),
  },
  (t) => [
    pgCore
      .uniqueIndex("sps_ee_bank_offer_active")
      .on(t.offerId)
      .where(sql`${t.endsAt} is null`),
    pgCore
      .index("sps_ee_bank_offer_history")
      .on(t.storeId, t.offerId, t.startsAt),
  ],
);

export const BankQuote = pgTable("bank_quote", {
  id: pgCore.uuid("id").primaryKey(),
  versionId: pgCore
    .uuid("version_id")
    .notNull()
    .references(() => BankVersion.id, { onDelete: "restrict" }),
  actorId: pgCore.uuid("actor_id").notNull(),
  terms: pgCore
    .jsonb("terms")
    .$type<
      import("@sps/ecommerce/relations/stores-to-products/sdk/model/src/lib/bank").IBankQuote
    >()
    .notNull(),
  receiptId: pgCore
    .uuid("receipt_id")
    .references(() => Transaction.id, { onDelete: "restrict" }),
  orderId: pgCore.uuid("order_id"),
  operationKey: pgCore.text("operation_key"),
});
