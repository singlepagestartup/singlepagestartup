import { WorkPayment } from "./work-payment";
import type { WorkLedger } from "./work-ledger";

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

it("requires approval of the customer's bank account before a new paid request", async () => {
  const payment = new WorkPayment({} as never);
  await expect(
    payment.select({
      storeId: "store",
      taskId: "task",
      orderIds: [],
      payer: "customer",
      payerId: "buyer",
      recipientId: "agent",
      currencyId: "token",
    }),
  ).rejects.toThrow("Approve a bank-serviced USD account");
});

it("uses the selected eligible USD wallet or the eligible primary wallet", async () => {
  const buyer = "buyer";
  const seller = buyer;
  const usd = "usd";
  const accounts = [
    "checking",
    "savings",
    "foreign-currency",
    "other-bank",
    "revenue",
    "agent-account",
  ];
  const wallets = accounts.map((id) => ({
    id,
    allowedCurrencyIds: [id === "foreign-currency" ? "rub" : usd],
  }));
  const revenue = {
    id: "revenue-assignment",
    role: "revenue",
    variant: "revenue",
    storeId: "merchant",
    walletId: "revenue",
    currencyId: usd,
  };
  const owned = accounts
    .filter((id) => id !== "agent-account")
    .map((id) => ({
      subjectId: buyer,
      billingModuleWalletId: id,
      title: id,
      variant: id === "checking" ? "default" : "secondary",
    }));
  const accessible = jest.fn(async (id: string) =>
    id === "assistant"
      ? [
          {
            subjectId: id,
            billingModuleWalletId: "agent-account",
            title: "USD",
            variant: "secondary",
          },
        ]
      : owned,
  );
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
  const selectedWorkPayer = jest.fn().mockResolvedValue("savings");
  const service = new WorkPayment({
    module: {
      subjectsToBillingModuleWallets: {
        accessible,
        forWallet: jest.fn().mockResolvedValue({ subjectId: seller }),
      },
    },
    modules: {
      ecommerce: {
        order: { work: { selectedWorkPayer } },
        storesToBillingModuleWallets: {
          settlement: async () => revenue,
          withCurrencies: async (rows: (typeof revenue)[]) => rows,
          current: servicing,
          findById: async () => revenue,
        },
      },
      billing: {
        wallet: {
          findById: async ({ id }: { id: string }) =>
            wallets.find((row) => row.id === id),
          find: async (query: {
            params: { filters: { and: { value: string[] }[] } };
          }) =>
            wallets.filter((row) =>
              query.params.filters.and[0].value.includes(row.id),
            ),
        },
        currency: { findById: async () => ({ slug: usd, minorUnitDigits: 8 }) },
      },
    },
  } as never);
  const selection = await service.customerWallets("merchant", buyer, usd);
  expect(selection.wallets.map((row) => row.id)).toEqual([
    "checking",
    "savings",
  ]);
  for (const selected of [
    "revenue",
    "other-bank",
    "foreign-currency",
    "unowned",
  ]) {
    await expect(
      service.approveWallets("merchant", buyer, usd, selected),
    ).rejects.toThrow("Select an eligible USD account");
  }
  await expect(
    service.approveWallets("merchant", buyer, usd),
  ).resolves.toMatchObject({ payerWalletId: "checking" });
  accessible.mockResolvedValueOnce(
    owned.map((row) => ({ ...row, variant: "secondary" })),
  );
  await expect(
    service.approveWallets("merchant", buyer, usd),
  ).rejects.toMatchObject({ reason: "wallet-unavailable" });
  const approvedWallets = await service.approveWallets(
    "merchant",
    buyer,
    usd,
    "savings",
  );
  expect(approvedWallets).toMatchObject({
    payerWalletId: "savings",
    recipientWalletId: "revenue",
    recipientSubjectId: seller,
    bankStoreId: "bank",
  });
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
    markupPercent: "20",
  };
  await service.holdRequest(ledger, hold);
  expect(selectedWorkPayer).toHaveBeenCalledWith(scope);
  expect(reserveCustomerRequest).toHaveBeenCalledWith(
    expect.objectContaining({
      amount: "2",
      senderId: buyer,
      workFunding: expect.objectContaining({
        payerWalletId: "savings",
        requestMarkupPercent: "20",
      }),
    }),
  );
  selectedWorkPayer.mockResolvedValueOnce("unowned");
  await expect(service.holdRequest(ledger, hold)).rejects.toMatchObject({
    reason: "wallet-unavailable",
  });
  expect(reserveCustomerRequest).toHaveBeenCalledTimes(1);

  const work = {
    storeId: "merchant",
    taskId: "task",
    orderIds: ["order"],
    payer: "customer" as const,
    payerId: buyer,
    recipientId: "assistant",
    currencyId: usd,
    approvedWallets,
  };
  await expect(service.select(work)).resolves.toMatchObject({
    payerId: buyer,
    recipientId: seller,
    workFunding: {
      payerWalletId: "savings",
      recipientWalletId: "revenue",
      assignmentId: revenue.id,
      orderId: "order",
      precision: 8,
    },
  });
  servicing.mockResolvedValueOnce([
    { walletId: "savings", storeId: "bank", role: "servicing" },
  ]);
  await expect(service.select(work)).rejects.toThrow(
    "Approved USD work accounts are unavailable",
  );
  accessible.mockResolvedValue(
    owned.filter((row) => row.billingModuleWalletId !== "checking"),
  );
  await expect(
    service.approveWallets("merchant", buyer, usd),
  ).resolves.toMatchObject({ payerWalletId: "savings" });
  accessible.mockResolvedValue([]);
  await expect(
    service.approveWallets("merchant", buyer, usd),
  ).rejects.toMatchObject({ reason: "wallet-unavailable" });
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
    markupPercent: "20",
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
