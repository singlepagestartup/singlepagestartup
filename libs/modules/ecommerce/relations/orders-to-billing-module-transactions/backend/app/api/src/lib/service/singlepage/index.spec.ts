import { randomUUID } from "node:crypto";
import type { Repository } from "../../repository";
import { Service, type IAllocation } from "./index";

it("leaves fee, exchange and refund instructions outside the manual allocation command", async () => {
  const withReceipt = jest.fn().mockResolvedValue(undefined);
  const service = new Service({ withReceipt } as unknown as Repository);
  const input = {
    orderId: randomUUID(),
    transactionId: randomUUID(),
    currencyId: randomUUID(),
    amount: "1",
  };
  await service.allocate({ ...input, purpose: "payout" });
  for (const purpose of ["service-fee", "exchange-credit", "refund"]) {
    await expect(
      service.allocate({ ...input, purpose } as IAllocation),
    ).rejects.toThrow();
  }
  expect(withReceipt).toHaveBeenCalledTimes(1);
});
