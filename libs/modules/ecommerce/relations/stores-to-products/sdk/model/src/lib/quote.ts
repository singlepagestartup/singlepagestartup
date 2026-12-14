export interface IOfferDestination {
  address?: string;
  region?: string;
  coordinates?: { latitude: number; longitude: number };
}
export interface IOfferServiceSelection {
  offerId: string;
  quantity: number;
  lineId?: string;
}
export interface IOfferQuoteInput {
  offerId: string;
  quantity: number;
  currencyId: string;
  lineId?: string;
  destination?: IOfferDestination;
  services?: IOfferServiceSelection[];
}
export interface IOfferQuoteIssue {
  code: string;
  offerId: string;
  message: string;
  available?: number;
}
export interface IOfferCharge {
  offerId: string;
  productId: string;
  storeId: string;
  providerStoreId: string;
  lineId?: string;
  role: "product" | "delivery" | "add-on";
  recurrence: "first" | "each";
  quantity: number;
  stockQuantity: number | null;
  availableQuantity: number | null;
  amount: string;
  /** Merchandise price quoted for quantity one. Null means that configuration cannot be priced. */
  unitAmount?: string | null;
  formula: string;
  formulaVersion: string;
  inputs: Record<string, string>;
}
export interface IOfferServiceOption {
  offerId: string;
  productId: string;
  serviceKey?: string;
  compatibleOfferIds?: string[];
  title: string;
  titles?: Partial<Record<string, string>>;
  role: "delivery" | "add-on";
  recurrence?: "first" | "each";
  receiptMethod?: "shipping" | "pickup" | "electronic";
  pricePreview?: {
    kind: "fixed" | "from";
    amount: string;
  };
  deliveryTariff?: {
    basis: "fixed" | "distance" | "calculated";
    fixedAmount?: string;
  };
  regionIds?: string[];
  currencyIds: string[];
}
export interface IOfferQuote {
  walletDeposit?: boolean;
  workPricing?: IOfferWorkPricing;
  workTariff?: IOfferWorkTariff;
  workMetered?: boolean;
  offerId: string;
  productId: string;
  storeId: string;
  currencyId: string;
  quantity: number;
  singleUnitPerOrder?: boolean;
  subscriptionInterval?: string;
  amount: string | null;
  availableQuantity: number | null;
  currencyIds: string[];
  serviceOptions: IOfferServiceOption[];
  /** Authoritative service choices, including the default fulfillment when available. */
  selectedServices?: IOfferServiceSelection[];
  /** Verified paid first-only fulfillment already covers this subscription period. */
  fulfillmentAlreadySatisfied?: boolean;
  charges: IOfferCharge[];
  issues: IOfferQuoteIssue[];
  destination?: IOfferDestination;
  version: string;
  expiresAt: string;
}
export interface IOfferWorkTariff {
  settlementCurrency?: "usd";
  reserveUsd?: string;
  currencyId: string;
  formula: string;
  formulaVersion: string;
  inputs: Record<string, string>;
}

export interface IOfferWorkFunding {
  currencyId: string;
  reserveUsd: string;
}

export interface IMeteredOfferWorkPricing
  extends
    IOfferWorkFunding,
    Omit<IOfferWorkTariff, "reserveUsd" | "settlementCurrency"> {
  mode: "metered";
  settlementCurrency: "usd";
}

export interface IFixedResultOfferWorkPricing {
  mode: "fixed-result";
  currencyId: string;
  price: string;
  reserveUsd?: string;
}

export type IOfferWorkPricing =
  IMeteredOfferWorkPricing | IFixedResultOfferWorkPricing;
