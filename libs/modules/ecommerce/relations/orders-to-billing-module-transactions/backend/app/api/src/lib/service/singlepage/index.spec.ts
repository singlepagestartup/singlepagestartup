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

it("allocates an action charge once while the original customer hold remains open", async () => {
  const orderId = randomUUID();
  const transactionId = randomUUID();
  const reservationId = randomUUID();
  const currencyId = randomUUID();
  const linkId = randomUUID();
  const input = {
    orderId,
    transactionId,
    currencyId,
    amount: "0.12",
    purpose: "purchase" as const,
  };
  const service = new Service({
    withReceipt: async (_id: string, operation: () => unknown) => operation(),
    settlementSource: async () => ({ reservationId }),
    allocationRecords: async () => [{ id: linkId, orderId }],
  } as unknown as Repository);
  Object.defineProperty(service, "modules", {
    value: {
      billing: {
        currency: { findById: async () => ({ id: currencyId }) },
        transaction: {
          findByIdReceipt: async ({ id }: { id: string }) =>
            id === reservationId
              ? {
                  id,
                  kind: "reserve",
                  state: "held",
                  purpose: "customer-work-hold",
                  currencyId,
                }
              : {
                  id,
                  kind: "transfer",
                  state: "posted",
                  purpose: "customer-work-payment",
                  currencyId,
                  amount: input.amount,
                  fundingPrecision: 2,
                },
        },
      },
    },
  });
  const link = {
    id: linkId,
    variant: "purchase",
    orderId,
    transactionId,
    orderIndex: 0,
    className: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const create = jest.spyOn(service, "create").mockResolvedValue(link);
  jest.spyOn(service, "findById").mockResolvedValue(link);
  jest
    .spyOn(service, "findAllocations")
    .mockResolvedValueOnce([])
    .mockResolvedValue([
      {
        ...link,
        orderLineId: null,
        currencyId,
        amount: input.amount,
      },
    ]);

  await expect(service.allocate(input)).resolves.toEqual(link);
  await expect(service.allocate(input)).resolves.toEqual(link);
  await expect(
    service.allocate({ ...input, orderId: randomUUID() }),
  ).rejects.toThrow("The customer work hold belongs to a different order");
  expect(create).toHaveBeenCalledTimes(1);
});
