import { ECOMMERCE_ORDER_LINE_QUANTITY_BOUNDS as quantityBounds } from "@sps/shared-utils";
import { validate, version } from "uuid";
import { Service } from "./index";
import {
  purchaseActionId,
  purchaseIdentity,
} from "../../order/purchase-attempt";

it.each([0, -1, 1.5, quantityBounds.max + 1])(
  "rejects quantity %s before reading the product",
  async (quantity) => {
    const findById = jest.fn();
    const service = new Service({
      modules: {
        ecommerce: {
          product: { findById },
        },
      },
    } as any);
    await expect(
      service.execute({
        id: "subject",
        productId: "product",
        data: { provider: "dummy", quantity },
      }),
    ).rejects.toThrow("Quantity");
    expect(findById).not.toHaveBeenCalled();
  },
);

it("uses the buyer, request ID and all accepted terms to distinguish purchase retries", () => {
  const data = {
    requestId: "confirm-123",
    offerId: "offer",
    storeId: "store",
    billingModuleCurrencyId: "currency",
    provider: "dummy",
    email: "purchase@example.test",
    account: "account",
    depositWalletId: "wallet",
    comment: "Leave at the entrance",
    expectedQuoteVersion: "v1",
    destination: { address: "Street", region: "Region" },
    services: [
      { offerId: "shipping", quantity: 1 },
      { offerId: "gift", quantity: 2 },
    ],
  };
  const original = purchaseIdentity("buyer", "product", data)!;
  const actionId = purchaseActionId(original.key);
  expect(validate(actionId)).toBe(true);
  expect(version(actionId)).toBe(5);
  expect(
    purchaseIdentity("buyer", "product", {
      ...data,
      services: [...data.services].reverse(),
      destination: { region: "Region", address: "Street" },
      billingModuleCurrencyId: undefined,
      billingModule: { currency: { id: "currency" } },
      quantity: 1,
    }),
  ).toEqual(original);
  for (const change of [
    { offerId: "new-offer" },
    { storeId: "new-store" },
    { quantity: 2 },
    { billingModuleCurrencyId: "new-currency" },
    { provider: "stripe" },
    { email: "another@example.test" },
    { account: "new-account" },
    { depositWalletId: "new-wallet" },
    { comment: "Use the gate" },
    { expectedQuoteVersion: "v2" },
    { destination: { address: "Other street" } },
    { services: [{ offerId: "shipping", quantity: 2 }] },
  ]) {
    const changed = purchaseIdentity("buyer", "product", {
      ...data,
      ...change,
    })!;
    expect(changed.key).toBe(original.key);
    expect(changed.requestFingerprint).not.toBe(original.requestFingerprint);
  }
  expect(
    purchaseIdentity("buyer", "other-product", data)?.requestFingerprint,
  ).not.toBe(original.requestFingerprint);
  expect(purchaseIdentity("other-buyer", "product", data)?.key).not.toBe(
    original.key,
  );
  expect(
    purchaseIdentity("buyer", "product", { ...data, requestId: "confirm-124" })
      ?.key,
  ).not.toBe(original.key);
});
