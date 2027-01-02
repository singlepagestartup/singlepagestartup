import type { Block } from "../../../website-builder/widget/singlepage/store-editor/interface";
export interface Labels {
  title: string;
  description?: string;
  shortDescription?: string;
  subtitle?: string;
  prefix?: string;
  suffix?: string;
}
export interface RecordInfo extends Labels {
  id: string;
  slug: string;
  adminTitle: string;
  variant: string;
  translations: Record<string, Labels>;
}
export interface Category extends RecordInfo {
  photos: string[];
  widgets: Block[];
  className: string;
}
export type FieldKind =
  "string" | "number" | "boolean" | "date" | "datetime" | "formula";
export interface AttributeKey extends RecordInfo {
  type: "feature" | "price" | "interval";
  field: FieldKind;
}
export interface Attribute {
  id: string;
  slug: string;
  adminTitle: string;
  variant: string;
  keyId: string;
  value: string;
  translations: Record<string, string>;
  currency: string;
}
export interface Fee {
  recipientStoreId?: string;
  offerId?: string;
  side: "" | "bid" | "ask";
  kind: "fixed" | "percentage";
  payer: "sender" | "recipient";
  basis: "source" | "target";
  value: string;
  refundable: boolean;
}
export interface BankPrice {
  base: string;
  quote: string;
  bid: string;
  ask: string;
  quoteSeconds: string;
  validUntil: string;
  fees: Fee[];
}
export interface Offer extends RecordInfo {
  service: string;
  kind: string;
  type: "one_off" | "subscription";
  sku: string;
  configurationKey: string;
  className: string;
  orderIndex: string;
  offerVariant: string;
  stock: string;
  singleUnitPerOrder: boolean;
  prices: { currency: string; amount: string }[];
  formula: string;
  workPaymentMode: string;
  funnelIds: string[];
  photos: string[];
  categoryIds: string[];
  attributeIds: string[];
  widgets: Block[];
  metadata: import("@sps/shared-utils/metadata").IEntityMetadata;
  seoCover?: File;
  bankPrice: BankPrice;
  interval: string;
  receiptMethod: string;
  requiredDelivery: boolean;
  standalone: boolean;
  closedForNewOrders: boolean;
  packages: {
    count: string;
    length_cm: string;
    width_cm: string;
    height_cm: string;
    weight_kg: string;
  }[];
  quoteMinutes: string;
  routeProfile: string;
  latitude: string;
  longitude: string;
  regionIds: string[];
  relatedIds: string[];
}
export const currencies = [
  "RUB",
  "USD",
  "EUR",
  "GBP",
  "CNY",
  "KZT",
  "USDT",
].map((code) => [code, code] as const);
export function info(id: string, title = "", slug = ""): RecordInfo {
  return {
    id,
    title,
    slug,
    adminTitle: title,
    variant: "default",
    translations: {},
  };
}
export function blankOffer(id: string): Offer {
  return {
    ...info(id),
    service: "",
    kind: "service",
    type: "one_off",
    sku: "",
    configurationKey: "",
    className: "",
    orderIndex: "0",
    offerVariant: "default",
    stock: "",
    singleUnitPerOrder: true,
    prices: [{ currency: "RUB", amount: "" }],
    formula: "",
    workPaymentMode: "fixed-result",
    funnelIds: [],
    photos: [],
    categoryIds: [],
    attributeIds: [],
    widgets: [],
    metadata: {},
    interval: "month",
    bankPrice: {
      base: "USD",
      quote: "RUB",
      bid: "",
      ask: "",
      quoteSeconds: "60",
      validUntil: "",
      fees: [],
    },
    receiptMethod: "",
    requiredDelivery: false,
    standalone: true,
    closedForNewOrders: false,
    packages: [],
    quoteMinutes: "",
    routeProfile: "drive",
    latitude: "",
    longitude: "",
    regionIds: [],
    relatedIds: [],
  };
}
export function kinds(en: boolean) {
  return [
    ["physical", en ? "Physical product" : "Физический товар"],
    ["digital", en ? "Digital product" : "Цифровой товар"],
    ["service", en ? "Service" : "Услуга"],
    ["delivery", en ? "Delivery" : "Доставка"],
    ["transfer", en ? "Bank transfer" : "Банковский перевод"],
    ["exchange", en ? "Currency exchange" : "Обмен валют"],
    ["deposit", en ? "Wallet deposit" : "Пополнение баланса"],
    ["commission", en ? "Commission" : "Комиссия"],
    ["tax", en ? "Tax" : "Налог"],
  ] as const;
}
export const money = (amount: string | number, currency: string, en: boolean) =>
  new Intl.NumberFormat(en ? "en-US" : "ru-RU", {
    ...(currency.length === 3 ? { style: "currency", currency } : {}),
    minimumFractionDigits: 0,
    maximumFractionDigits: 6,
  }).format(Number(amount)) + (currency.length === 3 ? "" : " " + currency);
export function offerPrice(item: Offer, en: boolean) {
  if (item.service === "transfer") return item.bankPrice.base;
  if (item.service === "exchange") {
    const b = item.bankPrice;
    return (
      "1 " +
      b.base +
      " · " +
      [b.bid, b.ask].filter(Boolean).join(" / ") +
      " " +
      b.quote
    );
  }
  return item.prices.map((p) => money(p.amount, p.currency, en)).join(" · ");
}
export function describe(
  a: Attribute,
  key: AttributeKey | undefined,
  en: boolean,
) {
  const raw =
    key?.field === "boolean"
      ? a.value === "true"
        ? en
          ? "Yes"
          : "Да"
        : en
          ? "No"
          : "Нет"
      : key?.field === "string"
        ? a.translations[en ? "en" : "ru"] || a.value
        : a.value.replace("T", " ");
  return [key?.prefix, raw, key?.suffix, a.currency].filter(Boolean).join(" ");
}
export const replaceRecord = <T extends { id: string }>(all: T[], item: T) =>
  all.some((x) => x.id === item.id)
    ? all.map((x) => (x.id === item.id ? item : x))
    : [...all, item];
