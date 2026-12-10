import type { IModel } from "./index";
import {
  getStoreOffersForProduct,
  selectStoreOfferForProduct,
} from "./store-offers-for-product";

const product = { id: "product", kind: "physical" };
const offer = {
  id: "offer-b",
  productId: product.id,
  storeId: "store-b",
  variant: "default",
  createdAt: new Date("2026-01-02T00:00:00Z"),
  settings: {},
} as IModel;

it("selects the earliest store offer for the product across stores without mutating the input", () => {
  const earlier = {
    ...offer,
    id: "offer-z",
    storeId: "store-z",
    createdAt: new Date("2026-01-01T00:00:00Z"),
  };
  const offers = [offer, earlier];
  expect(selectStoreOfferForProduct({ offers, product })).toBe(earlier);
  expect(
    selectStoreOfferForProduct({ offers: [...offers].reverse(), product }),
  ).toBe(earlier);
  expect(offers).toEqual([offer, earlier]);
});

it("breaks equal timestamps by stable offer id, including serialized timestamps", () => {
  const first = { ...offer, id: "offer-a" };
  const serialized = { ...offer, createdAt: offer.createdAt.toISOString() };
  expect(
    selectStoreOfferForProduct({
      offers: [serialized as unknown as IModel, first],
      product,
    }),
  ).toBe(first);
});

it("keeps the explicit eligible selection and does not substitute an invalid one", () => {
  const later = { ...offer, id: "later", createdAt: new Date("2026-02-01") };
  expect(
    selectStoreOfferForProduct({
      offers: [offer, later],
      product,
      offerId: later.id,
    }),
  ).toBe(later);
  expect(
    selectStoreOfferForProduct({
      offers: [offer],
      product,
      offerId: "missing",
    }),
  ).toBeUndefined();
  expect(
    selectStoreOfferForProduct({
      offers: [offer],
      product,
      storeId: "other-store",
    }),
  ).toBeUndefined();
});

it("excludes hidden, provider, closed and unrelated associations before selecting", () => {
  const ineligible = [
    { ...offer, id: "hidden", variant: "hidden" },
    { ...offer, id: "provider", variant: "provider" },
    { ...offer, id: "closed", settings: { closedForNewOrders: true } },
    { ...offer, id: "unrelated", productId: "other-product" },
  ];
  expect(
    getStoreOffersForProduct({ offers: [...ineligible, offer], product }),
  ).toEqual([offer]);
  expect(
    selectStoreOfferForProduct({
      offers: ineligible,
      product,
      offerId: "closed",
    }),
  ).toBeUndefined();
  expect(
    selectStoreOfferForProduct({
      offers: [offer],
      product: { ...product, id: "" },
    }),
  ).toBeUndefined();
});

it("selects a closed offer by ID only for an existing order", () => {
  const retired = {
    ...offer,
    id: "older-offer",
    createdAt: new Date("2026-01-01"),
    settings: { closedForNewOrders: true },
  };
  const input = { offers: [retired, offer], product };
  expect(selectStoreOfferForProduct(input)).toBe(offer);
  expect(
    selectStoreOfferForProduct({ ...input, offerId: retired.id }),
  ).toBeUndefined();
  expect(
    selectStoreOfferForProduct({
      ...input,
      offerId: retired.id,
      existingOrder: true,
    }),
  ).toBe(retired);
});

it("permits a service only when its offer is sold standalone", () => {
  const standalone = {
    ...offer,
    id: "standalone",
    settings: { standalone: true },
  };
  expect(
    selectStoreOfferForProduct({
      offers: [offer, standalone],
      product: { ...product, kind: "service" },
    }),
  ).toBe(standalone);
});

it("orders missing or invalid timestamps after dated offers, then by id", () => {
  const invalid = { ...offer, id: "a", createdAt: new Date("invalid") };
  const missing = {
    ...offer,
    id: "z",
    createdAt: undefined,
  } as unknown as IModel;
  expect(
    getStoreOffersForProduct({ offers: [missing, invalid, offer], product }),
  ).toEqual([offer, invalid, missing]);
});
