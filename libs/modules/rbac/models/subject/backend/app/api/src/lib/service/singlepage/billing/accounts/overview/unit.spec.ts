/**
 * BDD Suite: balances and receipts in the account overview.
 * Given a shop with multiple currencies and a customer with personal and business accounts
 * When they open the overview and request a statement
 * Then each balance appears once and historical holds retain their amounts.
 * Transfer accounts are visible to the principal parties, including on earlier receipts.
 * A fee recipient sees only the commission in its assigned currency.
 */
import type {
  IAccountWallet,
  IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import type { AccountServices } from "../access";
import { AccountOverview } from "../../../../startup/billing/accounts/overview";
import { AccountHistory } from "../../../../startup/billing/accounts/overview/history";

it("keeps historical hold amounts separate from transfers and scopes advances to their wallet", async () => {
  const record = {
    id: "request",
    createdAt: new Date(),
    kind: "reserve",
    state: "settled",
    purpose: "customer-work-hold",
    amount: "2.000000000000000000",
    currencyId: "usd",
    senderWalletId: "buyer",
    recipientWalletId: "store",
    settlement: { workAmount: "0.03966738" },
  };
  const provider = {
    ...record,
    id: "provider",
    purpose: "agent-work",
    advanceRecipientWalletId: "executor",
    advanceAmount: "0.03",
  };
  const transfer = {
    id: "transfer",
    createdAt: record.createdAt,
    kind: "transfer",
    state: "posted",
    amount: "1.250000000000000000",
    currencyId: "rub",
    senderWalletId: "buyer",
    recipientWalletId: "store",
  };
  const listWalletOperations = jest.fn().mockResolvedValue({
    items: [record, provider, transfer],
    nextCursor: null,
  });
  const overview = new AccountHistory({
    module: {
      subjectsToBillingModuleTransactions: {
        forWalletHistory: async () => [],
        initiators: async () => new Map(),
      },
    },
    modules: {
      billing: { transaction: { listWalletOperations } },
      ecommerce: {
        ordersToBillingModuleTransactions: {
          refundOrigins: async () => new Map(),
        },
        order: {
          walletSettlement: { acceptedForReceipts: async () => new Map() },
        },
        storesToProducts: {
          bank: { acceptedForReceipts: async () => new Map() },
        },
      },
    },
  } as unknown as AccountServices);
  const buyer = await overview.history(new Set(["buyer"]));
  expect(buyer.items.find(({ id }) => id === record.id)).toMatchObject({
    walletIds: ["buyer"],
    movements: [],
    reservationAmounts: [
      {
        walletId: "buyer",
        currencyId: "usd",
        amount: record.amount,
        chargedAmount: "0.03966738",
      },
    ],
  });
  expect(buyer.items.find(({ id }) => id === provider.id)).toMatchObject({
    walletIds: ["buyer"],
    movements: [],
    reservationAmounts: [
      {
        walletId: "buyer",
        currencyId: "usd",
        amount: provider.amount,
        chargedAmount: undefined,
      },
    ],
  });
  expect(buyer.items.find(({ id }) => id === transfer.id)).toMatchObject({
    senderWalletId: "buyer",
    recipientWalletId: "store",
    walletIds: ["buyer"],
    movements: [
      { walletId: "buyer", currencyId: "rub", amount: "-" + transfer.amount },
    ],
    reservationAmounts: undefined,
  });
  listWalletOperations.mockResolvedValue({
    items: [provider],
    nextCursor: null,
  });
  const executor = await overview.history(new Set(["executor"]));
  expect(executor.items[0]).toMatchObject({
    walletIds: ["executor"],
    movements: [],
  });
  expect(executor.items[0].reservationAmounts).toEqual([
    { walletId: "executor", currencyId: "usd", amount: "0.03", advance: true },
  ]);
});

it("identifies a bank settlement account only for participants in the principal transfer", async () => {
  const payment = {
    id: "payment",
    createdAt: new Date(),
    kind: "transfer",
    state: "posted",
    currencyId: "usd",
    senderWalletId: "customer",
    recipientWalletId: "settlement",
    walletPosting: {
      operationType: "transfer",
      movements: [
        {
          fromWalletId: "customer",
          toWalletId: "fees",
          amount: "1",
          currencyId: "rub",
        },
        {
          fromWalletId: "customer",
          toWalletId: "settlement",
          amount: "20",
          currencyId: "usd",
        },
      ],
      charges: [],
    },
  };
  const quote = {
    storeId: "bank",
    recipientAssignmentId: "original",
    recipientWalletId: "settlement",
  };
  const overview = new AccountHistory({
    module: {
      subjectsToBillingModuleTransactions: {
        forWalletHistory: async () => [],
        initiators: async () => new Map(),
      },
    },
    modules: {
      billing: {
        transaction: {
          listWalletOperations: async () => ({ items: [payment] }),
        },
      },
      ecommerce: {
        ordersToBillingModuleTransactions: {
          refundOrigins: async () => new Map(),
        },
        order: {
          walletSettlement: { acceptedForReceipts: async () => new Map() },
        },
        storesToProducts: {
          bank: {
            acceptedForReceipts: async () => new Map([[payment.id, quote]]),
          },
        },
        storesToBillingModuleWallets: {
          find: async () => [
            {
              id: "original",
              walletId: "settlement",
              storeId: "bank",
              variant: "bank-settlement",
              endsAt: new Date(),
            },
          ],
        },
        store: { find: async () => [{ id: "bank", title: { ru: "Банк" } }] },
      },
    },
  } as unknown as AccountServices);
  const statement = async (wallet: string, currency?: string) => {
    const { items } = await overview.history(
      new Set([wallet]),
      { limit: 1 },
      currency ? new Set([currency]) : undefined,
    );
    return items[0];
  };
  expect(await statement("customer", "usd")).toMatchObject({
    senderWalletId: "customer",
    recipientWalletId: "settlement",
    recipientStoreTitle: "Банк",
  });
  const collector = await statement("fees");
  const limited = await statement("customer", "rub");
  expect(collector.movements).toEqual([
    { walletId: "fees", currencyId: "rub", amount: "1" },
  ]);
  expect(limited.movements).toEqual([
    { walletId: "customer", currencyId: "rub", amount: "-1" },
  ]);
  for (const fee of [collector, limited]) {
    expect(fee).not.toHaveProperty("senderWalletId");
    expect(fee).not.toHaveProperty("recipientWalletId");
    expect(fee).not.toHaveProperty("recipientStoreTitle");
  }
});

it("lists each store wallet once with its assigned currencies, roles, and available balance", async () => {
  const current = async ({
    storeId,
    walletId,
    role,
  }: {
    storeId?: string;
    walletId?: string;
    role?: string;
  }) => {
    if (storeId === "store")
      return [
        { walletId: "shared-wallet", currencyId: "usd", role: "revenue" },
        { walletId: "shared-wallet", currencyId: "rub", role: "revenue" },
        { walletId: "shared-wallet", currencyId: "usd", role: "work-funding" },
        { walletId: "second-wallet", currencyId: "usd", role: "work-funding" },
      ].map((row) => ({ ...row, storeId: "store", startsAt: new Date(0) }));
    return walletId === "shared-wallet" && role === "servicing"
      ? [{ id: "bank-assignment", storeId: "bank" }]
      : [];
  };
  const findCurrencies = jest.fn().mockResolvedValue([
    { id: "usd", slug: "usd", title: "Dollar", minorUnitDigits: 8 },
    { id: "rub", slug: "rub", title: "Ruble", minorUnitDigits: 2 },
  ]);
  const getBalance = jest.fn().mockImplementation(async (id, currency) => {
    if (id === "shared-wallet" && currency === "usd") {
      return {
        total: "0.00123456",
        held: "0.00000010",
        available: "0.00123446",
      };
    }
    if (id === "shared-wallet" && currency === "rub") {
      return { total: "3.50", held: "0.25", available: "3.25" };
    }
    if (id === "second-wallet" && currency === "usd") {
      return { total: "0.02", held: "0.01", available: "0.01" };
    }
    return { total: "0", held: "0", available: "0" };
  });
  const overview = new AccountOverview({
    module: {
      subjectsToEcommerceModuleStores: {
        find: async () => [{ ecommerceModuleStoreId: "store" }],
      },
    },
    modules: {
      billing: {
        wallet: {
          find: async () => [
            { id: "shared-wallet", title: "Operations" },
            { id: "second-wallet", title: null },
          ],
        },
        currency: { find: findCurrencies },
        walletsToCurrencies: {
          currencyIdsByWallet: async () =>
            new Map([
              ["shared-wallet", ["usd", "rub"]],
              ["second-wallet", ["usd", "rub"]],
            ]),
        },
        transaction: { availableBalance: getBalance },
      },
      ecommerce: {
        storesToBillingModuleWallets: { current },
        store: {
          find: async () => [{ id: "store", slug: "Shop" }],
          findById: async ({ id }: { id: string }) => ({ id, slug: "Bank" }),
        },
      },
    },
  } as unknown as AccountServices);

  await expect(overview.storeWallets("owner", "store")).resolves.toMatchObject([
    {
      id: "shared-wallet",
      title: "Operations",
      bank: { id: "bank", title: "Bank" },
      balances: [
        {
          currencyId: "usd",
          code: "USD",
          currencyTitle: "Dollar",
          precision: 8,
          roles: ["revenue", "work-funding"],
          acceptsTransfers: true,
          total: "0.00123456",
          held: "0.00000010",
          available: "0.00123446",
        },
        {
          currencyId: "rub",
          code: "RUB",
          precision: 2,
          roles: ["revenue"],
          acceptsTransfers: true,
          total: "3.50",
          held: "0.25",
          available: "3.25",
        },
      ],
    },
    {
      id: "second-wallet",
      title: "",
      bank: null,
      balances: [
        {
          currencyId: "usd",
          code: "USD",
          precision: 8,
          roles: ["work-funding"],
          acceptsTransfers: true,
          total: "0.02",
          held: "0.01",
          available: "0.01",
        },
        {
          currencyId: "rub",
          roles: [],
          acceptsTransfers: false,
          available: "0",
        },
      ],
    },
  ]);
  await expect(overview.storeWallets("owner", "other-store")).rejects.toThrow(
    "Store ownership required",
  );
});

it("opens the customer's bank wallet for RUB deposits and USD payments ahead of historical and merchant accounts", () => {
  const personal: IAccountWallet = {
    id: "personal",
    title: "Personal",
    bank: { id: "bank", title: "Bank" },
    primary: false,
    currencyIds: ["rub", "usd"],
    balances: [],
  };
  const legacy = {
    ...personal,
    id: "legacy",
    primary: true,
    bank: null,
    currencyIds: ["token"],
  };
  const store = { ...personal, id: "store", storeId: "merchant" };
  const data: IWalletOverview = {
    wallets: [legacy, store, personal],
    currencies: [
      { id: "rub", code: "RUB", title: "Ruble", precision: 2 },
      { id: "usd", code: "USD", title: "Dollar", precision: 8 },
    ],
    offers: [],
    stores: [],
  };
  const overview = new AccountOverview({} as never);
  expect(
    overview.preferredPersonalWallet(data.wallets, data.currencies)?.id,
  ).toBe("personal");
  expect(
    overview.preferredPersonalWallet([store], data.currencies),
  ).toBeUndefined();
});
