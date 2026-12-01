import { WorkPayment } from "./work-payment";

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
  const billing = {
    transaction: {
      find: jest.fn().mockResolvedValue([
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
    },
  };
  const allocations = {
    find: jest.fn().mockResolvedValue([
      {
        transactionId: "hold-leg",
        purpose: "work-expense",
        amount: "3",
        orderId: "two",
      },
    ]),
  };
  const subject = {
    modules: {
      billing,
      crm: { tasksToEcommerceModuleOrders: { find: links } },
      ecommerce: {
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

it("retains default funding for accepted legacy work and rejects shared work with conflicting funding", async () => {
  const payerId = "original-owner";
  const recipientId = "worker";
  const currencyId = "token";
  const providerSubjectId = "external-provider";
  const accepted = {
    assignmentId: "old-assignment",
    walletId: "old-wallet",
    ownerId: payerId,
    currencyId,
  };
  const findByOrder = jest.fn(async (id: string) => {
    if (id === "legacy") {
      return { storeId: "store" };
    }
    return { storeId: "store", workFundingWallets: [accepted] };
  });
  const settlement = jest.fn();
  const providerWallet = {
    id: "external-provider-wallet",
    currencyMode: "single",
    allowedCurrencyIds: [currencyId],
  };
  const service = new WorkPayment({
    module: {
      subjectsToBillingModuleWallets: {
        ensureDefaultWallet: async (id: string) => id + "-wallet",
      },
    },
    modules: {
      ecommerce: {
        order: { work: { findByOrder } },
        storesToBillingModuleWallets: {
          settlement,
          withAssignmentLocks: (
            _scopes: unknown[],
            run: () => Promise<unknown>,
          ) => run(),
        },
      },
      billing: {
        currency: {
          findById: async () => ({
            id: currencyId,
            slug: "token",
            minorUnitDigits: 8,
          }),
        },
        wallet: {
          find: async () => [
            { id: payerId + "-wallet", currencyMode: null },
            { id: recipientId + "-wallet", currencyMode: null },
            providerWallet,
          ],
        },
      },
    },
  } as never);
  const input = {
    orderIds: ["legacy"],
    taskId: "task",
    storeId: "store",
    currencyId,
    providerSubjectId,
    payerId,
    recipientId,
    payer: "store-owner" as const,
  };
  await expect(service.select(input)).resolves.toMatchObject({
    payerId,
    workFunding: {
      payerWalletId: payerId + "-wallet",
      precision: 8,
      provider: { subjectId: providerSubjectId, walletId: providerWallet.id },
    },
  });
  await expect(
    service.select({ ...input, orderIds: ["legacy", "modern"] }),
  ).rejects.toThrow("different funding wallets");
  expect(settlement).not.toHaveBeenCalled();
  providerWallet.allowedCurrencyIds = ["different"];
  await expect(service.select(input)).rejects.toThrow(
    "does not support this currency",
  );
});
