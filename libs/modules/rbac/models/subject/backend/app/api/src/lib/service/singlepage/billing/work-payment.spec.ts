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
    find: jest
      .fn()
      .mockResolvedValue([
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
      ecommerce: { order:{work:{findByOrder:jest.fn().mockResolvedValue(null)}},ordersToBillingModuleTransactions: allocations },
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
