import * as pgCore from "drizzle-orm/pg-core";
import type {
  IOfferCharge,
  IOfferDestination,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as BillingModulePaymentIntent } from "@sps/billing/models/payment-intent/backend/repository/database";

export interface IAcceptedPurchaseCharge {
  offerId: string;
  productId: string;
  storeId: string;
  providerStoreId: string;
  role: "product" | "delivery" | "add-on";
  recurrence: "first" | "each";
  quantity: number;
  stockQuantity: number | null;
  amount: string;
  formula: string;
  formulaVersion: string;
  inputs: Record<string, string>;
  title?: string;
  storeTitle?: string;
  providerStoreTitle?: string;
}

export interface IPurchaseSnapshot {
  version: 1;
  currencyId: string;
  amount: string;
  orderAmount: string;
  purchaseType: "one_off" | "subscription";
  interval?: string;
  parentLineId: string | null;
  quoteVersion: string;
  quoteExpiresAt: string;
  charge: IAcceptedPurchaseCharge;
  destination: {
    address?: string;
    region?: string;
    pickupPointId?: string;
    coordinates?: { latitude: number; longitude: number };
  };
}

export type IAcceptedPurchaseTerms = Omit<
  IPurchaseSnapshot,
  "amount" | "currencyId" | "parentLineId" | "charge"
> & {
  charge: Omit<
    IAcceptedPurchaseCharge,
    "offerId" | "productId" | "storeId" | "providerStoreId" | "quantity"
  >;
};

export const walletCheckoutVariant = "wallet-checkout";

export interface IWalletPurchaseTerms {
  storeTitle: string;
  offerVersion: string;
  expiresAt: string;
  destination?: IOfferDestination;
  lines: Omit<
    IOfferCharge,
    "lineId" | "offerId" | "productId" | "storeId" | "providerStoreId"
  >[];
  workResultVersion?: number | null;
  bank?: {
    expiresAt: string;
    precision: number;
    principal?: string;
    fees: {
      tariffIndex: number;
      lineIndex?: number;
      amount: string;
      formula: string;
    }[];
  };
}

export const moduleName = "sps_ee";
export const table = "os_to_bg_me_pt_is_cvb";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(table, {
  id: pgCore.uuid("id").primaryKey().defaultRandom(),
  createdAt: pgCore.timestamp("created_at").notNull().defaultNow(),
  updatedAt: pgCore.timestamp("updated_at").notNull().defaultNow(),
  variant: pgCore.text("variant").notNull().default("default"),
  orderIndex: pgCore.integer("order_index").notNull().default(0),
  className: pgCore.text("class_name"),
  orderId: pgCore
    .uuid("or_id")
    .notNull()
    .references(() => Order.id, { onDelete: "cascade" }),
  billingModulePaymentIntentId: pgCore
    .uuid("bg_me_pt_it_id")
    .notNull()
    .references(() => BillingModulePaymentIntent.id, { onDelete: "cascade" }),
  reservationQuantity: pgCore
    .integer("reservation_quantity")
    .notNull()
    .default(0),
  reservationStatus: pgCore
    .text("reservation_status")
    .notNull()
    .default("none"),
  depositCreditedAt: pgCore.timestamp("deposit_credited_at", {
    withTimezone: true,
  }),
  walletPurchaseTerms: pgCore
    .jsonb("wallet_purchase_terms")
    .$type<IWalletPurchaseTerms>(),
  purchaseSnapshot: pgCore
    .jsonb("purchase_snapshot")
    .$type<IAcceptedPurchaseTerms>(),
});
