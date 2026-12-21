import type { ITransactionReceipt } from "@sps/billing/models/transaction/sdk/model";
import { randomUUID } from "node:crypto";
import type {
  IBankQuote,
  IBankQuoteRequest,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { BankOffers } from ".";

interface IAssignmentFilter {
  role: string;
  storeId?: string;
  walletId?: string;
  currencyId?: string;
}

function fixture() {
  const senderWalletId = randomUUID();
  const recipientWalletId = randomUUID();
  const currencyId = randomUUID();
  const fundingStoreId = randomUUID();
  const bankId = randomUUID();
  const offerId = randomUUID();
  const servicing = [senderWalletId, recipientWalletId].map((walletId) => ({
    id: randomUUID(),
    storeId: bankId,
    walletId,
    variant: "servicing",
    endsAt: null,
  }));
  const request: IBankQuoteRequest = {
    senderWalletId,
    recipientWalletId,
    currencyId,
    targetCurrencyId: currencyId,
    fundingStoreId,
    operationType: "transfer",
    mode: "credit",
    quantity: "10",
    purpose: "Store account funding",
  };
  let fundingWalletId: string = recipientWalletId;
  let fundingRole = "work-funding";
  let assignmentLocked = false;
  const reads: { filters: IAssignmentFilter; locked: boolean }[] = [];
  const current = async (filters: IAssignmentFilter) => {
    if (filters.role === "servicing") {
      return servicing.filter(({ walletId }) => filters.walletId === walletId);
    }
    reads.push({ filters, locked: assignmentLocked });
    if (
      filters.role === fundingRole &&
      filters.storeId === fundingStoreId &&
      filters.currencyId === currencyId &&
      filters.walletId === fundingWalletId
    ) {
      return [{ id: randomUUID(), ...filters }];
    }
    return [];
  };
  const withAssignmentLocks = jest.fn(
    async (_scopes: unknown[], run: () => Promise<unknown>) => {
      assignmentLocked = true;
      try {
        return await run();
      } finally {
        assignmentLocked = false;
      }
    },
  );
  const quotes = new Map<
    string,
    { terms: IBankQuote; receiptId: string | null }
  >();
  const operationKey = "fund-store";
  const receipt: ITransactionReceipt = {
    id: randomUUID(),
    createdAt: new Date(),
    updatedAt: new Date(),
    operationKey,
    operationType: "transfer",
    purpose: request.purpose,
    kind: "transfer",
    state: "posted",
    amount: request.quantity,
    advanceAmount: "0",
    currencyId,
    fundingPrecision: null,
    settlement: null,
    walletPosting: null,
  };
  const findByIdReceipt = jest.fn(async () => receipt);
  const postWalletOperation = jest.fn().mockResolvedValue(receipt);
  const acceptBankQuote = jest.fn(async (id: string, receiptId: string) => {
    quotes.get(id)!.receiptId = receiptId;
  });
  const bank = new BankOffers({
    repository: { atomic: async (run: () => Promise<unknown>) => run() },
    findById: async () => ({ id: offerId, sku: "transfer", storeId: bankId }),
    modules: {
      billing: {
        currency: { findById: async () => ({ id: currencyId, slug: "usd" }) },
        wallet: {
          findById: async () => ({ allowedCurrencyIds: [currencyId] }),
        },
        transaction: {
          repository: { lockOperation: async () => undefined },
          walletOperationByKey: async () => undefined,
          postWalletOperation,
          findByIdReceipt,
        },
      },
    },
    module: {
      storesToBillingModuleWallets: {
        current,
        find: async () => servicing,
        withCurrencies: async (rows: unknown[]) => rows,
        scope: ({ walletId }: { walletId: string }) => ({
          role: "servicing",
          walletId,
        }),
        withAssignmentLocks,
      },
      orderService: async () => ({
        repository: {
          insertBankQuote: async (terms: IBankQuote) => {
            quotes.set(terms.id, { terms, receiptId: null });
          },
          lockBankQuote: async (id: string) => quotes.get(id),
          acceptBankQuote,
        },
      }),
      ordersToBillingModuleTransactions: {
        repository: { acceptedBankQuotes: async () => [] },
      },
    },
  } as unknown as ConstructorParameters<typeof BankOffers>[0]);
  const startsAt = new Date();
  const validUntil = new Date(startsAt.getTime() + 60_000);
  jest.spyOn(bank, "forStore").mockResolvedValue([
    {
      id: randomUUID(),
      offerId,
      storeId: bankId,
      sku: "transfer",
      startsAt,
      endsAt: validUntil,
      validUntil,
      quoteSeconds: 60,
      baseCurrencyId: currencyId,
      quoteCurrencyId: currencyId,
      bid: null,
      ask: null,
      fees: [],
    },
  ]);

  return {
    bank,
    request,
    quoteForConfirmation: (quoteId: string) => ({
      quoteId,
      operationKey,
      senderWalletId,
    }),
    reassign(walletId: string, role = fundingRole) {
      fundingWalletId = walletId;
      fundingRole = role;
    },
    reads,
    receipt,
    findByIdReceipt,
    withAssignmentLocks,
    postWalletOperation,
    acceptBankQuote,
  };
}

it("locks both Store settlement roles before confirming and rejects a replaced recipient", async () => {
  const f = fixture();
  const { fundingStoreId: storeId, currencyId, recipientWalletId } = f.request;
  const quote = await f.bank.quote(f.request);
  expect(quote.fundingStoreId).toBe(storeId);
  f.reassign(randomUUID());

  await expect(
    f.bank.confirm(f.quoteForConfirmation(quote.id)),
  ).rejects.toThrow("not an active Store settlement wallet");
  expect(f.postWalletOperation).not.toHaveBeenCalled();
  expect(f.withAssignmentLocks).toHaveBeenCalledWith(
    expect.arrayContaining([
      { storeId, currencyId, role: "revenue" },
      { storeId, currencyId, role: "work-funding" },
    ]),
    expect.any(Function),
  );
  expect(f.reads.slice(-2)).toEqual([
    {
      locked: true,
      filters: {
        storeId,
        currencyId,
        role: "revenue",
        walletId: recipientWalletId,
      },
    },
    {
      locked: true,
      filters: {
        storeId,
        currencyId,
        role: "work-funding",
        walletId: recipientWalletId,
      },
    },
  ]);
  await expect(f.bank.quote(f.request)).rejects.toThrow(
    "not an active Store settlement wallet",
  );
  await expect(
    f.bank.quote({ ...f.request, fundingStoreId: undefined }),
  ).resolves.toMatchObject({ recipientWalletId });
});

it("confirms a renewed assignment for the original recipient and replays its receipt after reassignment", async () => {
  const f = fixture();
  const quote = await f.bank.quote(f.request);
  const command = f.quoteForConfirmation(quote.id);
  f.reassign(f.request.recipientWalletId, "revenue");

  const original = await f.bank.confirm(command);
  expect(original.receipt).toEqual(f.receipt);
  expect(f.postWalletOperation).toHaveBeenCalledWith(
    expect.objectContaining({ recipientWalletId: f.request.recipientWalletId }),
  );
  expect(f.acceptBankQuote).toHaveBeenCalledWith(quote.id, f.receipt.id);

  f.reassign(randomUUID());
  await expect(f.bank.confirm(command)).resolves.toEqual(original);
  expect(f.findByIdReceipt).toHaveBeenCalledWith({ id: f.receipt.id });
  expect(f.postWalletOperation).toHaveBeenCalledTimes(1);
  expect(f.withAssignmentLocks).toHaveBeenCalledTimes(1);
});
