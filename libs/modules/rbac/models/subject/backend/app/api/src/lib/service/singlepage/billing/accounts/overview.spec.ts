import type {
  IAccountWallet,
  IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import type { AccountServices } from "./access";
import { AccountOverview } from "./overview";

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
  const listWalletOperations = jest.fn().mockResolvedValue({
    items: [record, provider],
    nextCursor: null,
  });
  const overview = new AccountOverview({
    module: {
      subjectsToBillingModuleTransactions: { forWalletHistory: async () => [] },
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
  expect(buyer.items[0]).toMatchObject({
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
  expect(buyer.items[1].reservationAmounts?.[0].chargedAmount).toBeUndefined();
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

it("lists each store wallet once with its assigned currencies, roles, and available balance", async () => {
  const current = jest
    .fn()
    .mockImplementation(async ({ storeId, walletId, role }) => {
      if (storeId === "store" && role === "revenue") {
        return [
          { walletId: "shared-wallet", currencyId: "usd" },
          { walletId: "shared-wallet", currencyId: "rub" },
          { walletId: "shared-wallet", currencyId: "usd" },
        ];
      }
      if (storeId === "store" && role === "work-funding") {
        return [
          { walletId: "shared-wallet", currencyId: "usd" },
          { walletId: "second-wallet", currencyId: "usd" },
        ];
      }
      if (walletId === "shared-wallet" && role === "servicing") {
        return [{ id: "bank-assignment", storeId: "bank" }];
      }
      return [];
    });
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
    return { total: "0", held: "0", available: "0" };
  });
  const overview = new AccountOverview({
    module: {
      subjectsToBillingModuleWallets: {
        forWallet: async (id: string) => ({
          subjectId: "other-owner",
          title: id === "shared-wallet" ? "Settlement" : "Work",
        }),
      },
    },
    modules: {
      billing: {
        currency: { find: findCurrencies },
        wallet: {
          find: async () => [
            {
              id: "shared-wallet",
              currencyMode: "single",
              allowedCurrencyIds: ["usd"],
            },
            {
              id: "second-wallet",
              currencyMode: null,
              allowedCurrencyIds: null,
            },
          ],
        },
        transaction: { availableBalance: getBalance },
      },
      ecommerce: {
        storesToBillingModuleWallets: { current },
        store: {
          findById: async ({ id }: { id: string }) => ({ id, slug: "Bank" }),
        },
      },
    },
  } as unknown as AccountServices);

  await expect(overview.storeWallets("store")).resolves.toEqual([
    {
      id: "shared-wallet",
      title: "Settlement",
      bank: { id: "bank", title: "Bank" },
      balances: [
        {
          currencyId: "usd",
          code: "USD",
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
          acceptsTransfers: false,
          total: "0",
          held: "0",
          available: "0",
        },
      ],
    },
    {
      id: "second-wallet",
      title: "Work",
      bank: null,
      balances: [
        {
          currencyId: "usd",
          code: "USD",
          precision: 8,
          roles: ["work-funding"],
          acceptsTransfers: false,
          total: "0",
          held: "0",
          available: "0",
        },
      ],
    },
  ]);
  await expect(overview.storeWallets("other-store")).resolves.toEqual([]);
  expect(findCurrencies).toHaveBeenCalledTimes(1);
  expect(getBalance.mock.calls).toEqual([
    ["shared-wallet", "usd"],
    ["shared-wallet", "rub"],
    ["second-wallet", "usd"],
  ]);
});

it("opens the customer's bank wallet for RUB deposits and USD payments ahead of historical and merchant accounts", () => {
  const personal: IAccountWallet = {
    id: "personal",
    title: "Personal",
    ownerId: "buyer",
    bank: { id: "bank", title: "Bank" },
    primary: false,
    mode: "multi",
    allowedCurrencyIds: ["rub", "usd"],
    balances: [],
  };
  const legacy = {
    ...personal,
    id: "legacy",
    primary: true,
    bank: null,
    allowedCurrencyIds: ["token"],
  };
  const store = { ...personal, id: "store", ownerId: "merchant" };
  const data: IWalletOverview = {
    wallets: [legacy, store, personal],
    currencies: [
      { id: "rub", code: "RUB", title: "Ruble", precision: 2 },
      { id: "usd", code: "USD", title: "Dollar", precision: 8 },
    ],
    offers: [],
    receipts: [],
  };
  const overview = new AccountOverview({} as never);
  expect(
    overview.preferredPersonalWallet(data.wallets, data.currencies, "buyer")
      ?.id,
  ).toBe("personal");
  expect(
    overview.preferredPersonalWallet([store], data.currencies, "buyer"),
  ).toBeUndefined();
});
