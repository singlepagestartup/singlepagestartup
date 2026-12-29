import { randomUUID } from "node:crypto";
import type { Repository } from "../../repository";
import { Service, type IAllocation } from "./index";

it("leaves fee, exchange and refund instructions outside the manual allocation command", async () => {
  const input = {
    orderId: randomUUID(),
    transactionId: randomUUID(),
    currencyId: randomUUID(),
    amount: "1",
  };
  const allocations: Record<string, unknown>[] = [];
  const service = new Service({
    withReceipt: async (_id: string, operation: () => unknown) => operation(),
    insert: async (data: Record<string, unknown>) => {
      const link = { ...data, id: randomUUID() };
      allocations.push(link);
      return link;
    },
  } as unknown as Repository);
  Object.assign(service, {
    allocationRecords: async () => allocations,
    acceptedBankQuotes: async () => [
      {
        terms: {
          payoutStoreId: randomUUID(),
          payoutAssignmentId: randomUUID(),
        },
      },
    ],
  });
  Object.defineProperty(service, "modules", {
    value: {
      billing: {
        currency: { findById: async () => ({ id: input.currencyId }) },
        transaction: {
          findByIdReceipt: async () => ({
            id: input.transactionId,
            kind: "transfer",
            state: "posted",
            amount: input.amount,
            currencyId: input.currencyId,
            walletPosting: {
              operationType: "payout",
              currencyPrecisions: { [input.currencyId]: 2 },
            },
          }),
        },
      },
    },
  });
  for (const purpose of ["service-fee", "exchange-credit", "refund"]) {
    await expect(
      service.allocate({ ...input, purpose } as IAllocation),
    ).rejects.toMatchObject({ issues: [{ path: ["purpose"] }] });
  }
  const link = await service.allocate({ ...input, purpose: "payout" });
  expect(allocations).toEqual([
    {
      id: link.id,
      orderId: input.orderId,
      transactionId: input.transactionId,
      variant: "payout",
    },
  ]);
});

it("allocates an action charge once while the original customer hold remains open", async () => {
  const orderId = randomUUID();
  const transactionId = randomUUID();
  const reservationId = randomUUID();
  const currencyId = randomUUID();
  const input = {
    orderId,
    transactionId,
    currencyId,
    amount: "0.12",
    purpose: "purchase" as const,
  };
  const funding = {
    id: randomUUID(),
    orderId,
    transactionId: reservationId,
    variant: "work-funding",
  };
  const allocations = [funding];
  const charge = {
    id: transactionId,
    kind: "transfer",
    state: "posted",
    purpose: "customer-work-payment",
    currencyId,
    amount: input.amount,
    fundingPrecision: 2,
  };
  const service = new Service({
    withReceipt: async (_id: string, operation: () => unknown) => operation(),
    insert: async (data: Omit<typeof funding, "id">) => {
      const link = { ...data, id: randomUUID() };
      allocations.push(link);
      return link;
    },
    findFirstByField: async (_field: string, id: string) =>
      allocations.find((link) => link.id === id) ?? null,
  } as unknown as Repository);
  Object.assign(service, {
    settlementSource: async () => ({ reservationId }),
    allocationRecords: async ({
      receiptIds,
      variants,
    }: Parameters<Service["allocationRecords"]>[0]) =>
      allocations
        .filter(
          (link) =>
            receiptIds?.includes(link.transactionId) &&
            variants.includes(link.variant),
        )
        .map((link) => ({ ...link, orderLineId: null, parentId: null })),
  });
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
              : charge,
          findReceipt: async () => [charge],
        },
      },
    },
  });
  const link = await service.allocate(input);
  await expect(service.allocate(input)).resolves.toEqual(link);
  await expect(
    service.allocate({ ...input, orderId: randomUUID() }),
  ).rejects.toThrow("The customer work hold belongs to a different order");
  expect(allocations).toEqual([
    funding,
    { id: link.id, orderId, transactionId, variant: "purchase" },
  ]);
});
