import { randomUUID } from "node:crypto";
import type { IModel as Receipt } from "@sps/billing/models/transaction/sdk/model";
import type { Repository } from "../../repository";
import { Service } from "./index";

it("resolves an opaque charge label after the posted fees change order", () => {
  const service = new Service({} as Repository);
  const receipt = {
    currencyId: "usd",
    walletPosting: {
      charges: [
        { id: "recipient-fee", currencyId: "rub" },
        { id: "sender-fee", currencyId: "usd" },
      ],
    },
  } as Receipt;
  expect(
    service.receiptCurrencyId(receipt, {
      variant: "service-fee",
      chargeId: "sender-fee",
    }),
  ).toBe("usd");
  expect(() =>
    service.receiptCurrencyId(receipt, {
      variant: "service-fee",
      chargeId: "missing",
    }),
  ).toThrow("missing from receipt");
});

it("accepts Billing charge labels and rejects new product refunds before acquiring a ledger lock", async () => {
  const withReceipt = jest.fn().mockResolvedValue(undefined);
  const service = new Service({ withReceipt } as unknown as Repository);
  const input = {
    orderId: randomUUID(),
    transactionId: randomUUID(),
    currencyId: randomUUID(),
    amount: "1",
    chargeId: "issuer-fee",
  };
  await service.allocate({ ...input, purpose: "service-fee" });
  expect(withReceipt).toHaveBeenCalledTimes(1);
  await expect(
    service.allocate({ ...input, purpose: "fee-refund" }),
  ).rejects.toThrow();
  expect(withReceipt).toHaveBeenCalledTimes(1);
});
