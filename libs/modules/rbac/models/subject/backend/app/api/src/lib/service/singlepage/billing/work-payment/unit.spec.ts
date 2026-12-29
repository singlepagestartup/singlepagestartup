import { WorkPayment } from "./index";
import type { WorkLedger } from "../work-ledger";

it("returns only the unallocated portion of legacy work and marks shared tasks for review", async () => {
  const links = jest
    .fn()
    .mockResolvedValueOnce([
      { taskId: "shared", orderId: "one" },
      { taskId: "single", orderId: "one" },
    ])
    .mockResolvedValueOnce([
      { taskId: "shared", orderId: "one" },
      { taskId: "shared", orderId: "two" },
      { taskId: "single", orderId: "one" },
    ]);
  const subjectsToBillingModuleTransactions = {
    forTasks: jest.fn().mockResolvedValue([
      {
        id: "hold",
        kind: "reserve",
        state: "settled",
        taskId: "shared",
        amount: "12",
        settlement: { workAmount: "8" },
        currencyId: "rub",
      },
      {
        id: "hold-leg",
        kind: "transfer",
        state: "posted",
        taskId: "shared",
        reservationId: "hold",
        amount: "8",
        currencyId: "rub",
      },
      {
        id: "old-transfer",
        kind: "transfer",
        state: "posted",
        taskId: "single",
        amount: "2.000000000000000001",
        currencyId: "token",
      },
      {
        id: "unresolved",
        kind: "reserve",
        state: "held",
        taskId: "shared",
        amount: "20",
        currencyId: "rub",
      },
    ]),
  };
  const allocations = {
    findAllocations: jest.fn().mockResolvedValue([
      {
        transactionId: "hold-leg",
        purpose: "work-expense",
        amount: "3",
        orderId: "two",
      },
    ]),
  };
  const subject = {
    module: { subjectsToBillingModuleTransactions },
    modules: {
      ecommerce: {
        ordersToCrmModuleTasks: { find: links },
        order: { work: { findByOrder: jest.fn().mockResolvedValue(null) } },
        ordersToBillingModuleTransactions: allocations,
      },
    },
  };
  const result = await new WorkPayment(subject as never).legacyExpenses(
    "store",
    "one",
  );
  expect(result).toEqual([
    {
      id: "hold",
      receiptId: "hold",
      source: "wallet",
      purpose: "work-expense",
      amount: "5",
      currencyId: "rub",
      allocationStatus: "unallocated",
    },
    {
      id: "old-transfer",
      receiptId: "old-transfer",
      source: "wallet",
      purpose: "work-expense",
      amount: "2.000000000000000001",
      currencyId: "token",
      allocationStatus: "legacy",
    },
  ]);
});

it("reserves the primary or sole eligible personal USD account at the merchant's bank", async () => {
  const buyer = "buyer";
  const seller = buyer;
  const usd = "usd";
  const accounts = [
    "checking",
    "savings",
    "foreign-currency",
    "other-bank",
    "revenue",
  ];
  const currencies = new Map(
    accounts.map((id) => [id, [id === "foreign-currency" ? "rub" : usd]]),
  );
  const revenue = {
    id: "revenue-assignment",
    role: "revenue",
    variant: "revenue",
    storeId: "merchant",
    walletId: "revenue",
    currencyId: usd,
  };
  const owned = accounts.map((id) => ({
    subjectId: buyer,
    billingModuleWalletId: id,
    title: id,
    variant: id === "checking" ? "default" : "secondary",
  }));
  const accessible = jest.fn().mockResolvedValue(owned);
  const servicing = jest.fn(
    async ({
      walletId,
      walletIds,
    }: {
      walletId?: string;
      walletIds?: string[];
    }) =>
      (walletIds ?? [walletId])
        .filter((id) => id && id !== "other-bank")
        .map((id) => ({ walletId: id, storeId: "bank", role: "servicing" })),
  );
  const service = new WorkPayment({
    module: {
      subjectsToBillingModuleWallets: {
        accessible,
        forWallet: jest.fn().mockResolvedValue({ subjectId: seller }),
      },
    },
    modules: {
      ecommerce: {
        storesToBillingModuleWallets: {
          find: async () => [revenue],
          settlement: async () => revenue,
          current: servicing,
        },
      },
      billing: {
        wallet: {
          find: async () => accounts.map((id) => ({ id })),
          findById: async ({ id }: { id: string }) =>
            accounts.includes(id) ? { id } : undefined,
        },
        walletsToCurrencies: {
          currencyIdsByWallet: async () => currencies,
          hasCurrency: async (id: string, currencyId: string) =>
            currencies.get(id)?.includes(currencyId),
        },
        currency: { findById: async () => ({ slug: usd, minorUnitDigits: 8 }) },
      },
    },
  } as never);
  const reserveCustomerRequest = jest.fn();
  const ledger = {
    customerRequest: jest.fn().mockResolvedValue(null),
    reserveCustomerRequest,
  } as unknown as WorkLedger;
  const scope = {
    storeId: "merchant",
    taskId: "task",
    orderId: "order",
    customerId: buyer,
  };
  const hold = {
    ...scope,
    eventId: "request",
    currencyId: usd,
    amount: "2",
  };
  await service.holdRequest(ledger, hold);
  expect(reserveCustomerRequest).toHaveBeenLastCalledWith(
    expect.objectContaining({
      amount: "2",
      senderId: buyer,
      workFunding: expect.objectContaining({
        payerWalletId: "checking",
        recipientWalletId: "revenue",
        precision: 8,
      }),
    }),
  );
  accessible.mockResolvedValueOnce(
    owned.map((row) => ({ ...row, variant: "secondary" })),
  );
  await expect(service.holdRequest(ledger, hold)).rejects.toMatchObject({
    reason: "wallet-unavailable",
  });
  accessible.mockResolvedValueOnce(
    owned.filter((row) => row.billingModuleWalletId !== "checking"),
  );
  await service.holdRequest(ledger, hold);
  expect(reserveCustomerRequest).toHaveBeenLastCalledWith(
    expect.objectContaining({
      workFunding: expect.objectContaining({ payerWalletId: "savings" }),
    }),
  );
  accessible.mockResolvedValueOnce([]);
  await expect(service.holdRequest(ledger, hold)).rejects.toMatchObject({
    reason: "wallet-unavailable",
  });
  expect(reserveCustomerRequest).toHaveBeenCalledTimes(2);
});

it("reuses an open hold and refuses to reopen a terminal customer request", async () => {
  const operation = {
    storeId: "store",
    taskId: "task",
    orderId: "order",
    eventId: "original-request",
    customerId: "buyer",
    currencyId: "usd",
    amount: "2",
  };
  const previous = {
    id: "hold",
    taskId: operation.taskId,
    senderId: operation.customerId,
    currencyId: operation.currencyId,
    workFunding: { orderId: operation.orderId },
    state: "settled",
  };
  const ledger = {
    customerRequest: jest.fn().mockResolvedValue(previous),
    reserveCustomerRequest: jest.fn(),
  };
  const service = new WorkPayment({} as never);
  await expect(
    service.holdRequest(ledger as unknown as WorkLedger, operation),
  ).rejects.toThrow("already finished");
  ledger.customerRequest.mockResolvedValue({ ...previous, state: "held" });
  await expect(
    service.holdRequest(ledger as unknown as WorkLedger, operation),
  ).resolves.toMatchObject({ id: previous.id, state: "held" });
  expect(ledger.reserveCustomerRequest).not.toHaveBeenCalled();
});
