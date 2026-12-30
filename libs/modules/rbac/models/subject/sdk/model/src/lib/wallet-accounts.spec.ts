/**
 * BDD Suite: a caller chooses a wallet action.
 * Given valid wallet and store identifiers
 * When an input tries to change the action or use bank servicing as a settlement assignment
 * Then the SDK rejects it before submission.
 */
import { randomUUID } from "node:crypto";
import {
  assignStoreWalletSchema,
  confirmWalletTransferSchema,
  confirmStoreWalletTransferSchema,
  quoteWalletTransferSchema,
} from "@sps/rbac/models/subject/sdk/model";

const storeId = randomUUID(),
  walletId = randomUUID();
const confirmation = {
  walletId,
  quoteId: randomUUID(),
  operationKey: "transfer",
};
it("keeps a personal confirmation distinct from a store transfer and excludes refund instructions", () => {
  expect(confirmWalletTransferSchema.parse(confirmation)).toEqual(confirmation);
  expect(confirmStoreWalletTransferSchema.safeParse(confirmation).success).toBe(
    false,
  );
  for (const extra of [
    { operation: "refund" },
    { complete: true },
    { expectedRemaining: "20" },
    { storeId },
    { kind: "exchange" },
    { payoutStoreId: storeId },
    { data: confirmation },
  ])
    expect(
      confirmWalletTransferSchema.safeParse({ ...confirmation, ...extra })
        .success,
    ).toBe(false);
});

it("requires a settlement role and positive amount without losing fractional precision", () => {
  expect(
    assignStoreWalletSchema.safeParse({ storeId, walletId, role: "servicing" })
      .success,
  ).toBe(false);
  const currencyId = randomUUID();
  const quote = {
    walletId,
    recipientWalletId: randomUUID(),
    currencyId,
    targetCurrencyId: currencyId,
    mode: "debit",
    purpose: "Supplies",
    quantity: "0.00000001",
  };
  expect(quoteWalletTransferSchema.parse(quote)).toEqual(quote);
  for (const quantity of ["0", "-1", "1e10", "0.00"])
    expect(
      quoteWalletTransferSchema.safeParse({ ...quote, quantity }).success,
    ).toBe(false);
});
