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
    role: "servicing",
    startsAt: new Date(),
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
  let fundingStartsAt = new Date();
  let pendingAssignment: { role: string; walletId: string } | undefined;
  const current = async (filters: IAssignmentFilter) => {
    if (filters.role === "servicing") {
      return servicing.filter(({ walletId }) => filters.walletId === walletId);
    }
    if (
      filters.role === fundingRole &&
      filters.storeId === fundingStoreId &&
      filters.currencyId === currencyId &&
      filters.walletId === fundingWalletId
    ) {
      return [{ id: randomUUID(), startsAt: fundingStartsAt, ...filters }];
    }
    return [];
  };
  // A concurrent administrator finishes a reassignment while confirmation is waiting.
  async function withAssignmentLocks(
    scopes: IAssignmentFilter[],
    run: () => Promise<unknown>,
  ) {
    if (
      pendingAssignment &&
      scopes.some(
        ({ role, storeId, currencyId: assignedCurrency }) =>
          role === pendingAssignment?.role &&
          storeId === fundingStoreId &&
          assignedCurrency === currencyId,
      )
    ) {
      fundingRole = pendingAssignment.role;
      fundingWalletId = pendingAssignment.walletId;
      pendingAssignment = undefined;
    }
    return run();
  }
  const quotes = new Map<
    string,
    { terms: IBankQuote; receiptId: string | null }
  >();
  const operationKey = "fund-store";
  const ledger: {
    id: string;
    operationKey: string;
    recipientWalletId: string;
  }[] = [];
  async function postWalletOperation({
    operationKey,
    recipientWalletId,
  }: {
    operationKey: string;
    recipientWalletId: string;
  }) {
    const receipt = { id: randomUUID(), operationKey, recipientWalletId };
    ledger.push(receipt);
    return receipt;
  }
  async function acceptBankQuote(id: string, receiptId: string) {
    quotes.get(id)!.receiptId = receiptId;
  }
  const bank = new BankOffers({
    repository: { atomic: async (run: () => Promise<unknown>) => run() },
    findById: async () => ({ id: offerId, sku: "transfer", storeId: bankId }),
    modules: {
      billing: {
        currency: { findById: async () => ({ id: currencyId, slug: "usd" }) },
        wallet: { findById: async ({ id }: { id: string }) => ({ id }) },
        walletsToCurrencies: {
          hasCurrency: async (_id: string, coin: string) => coin === currencyId,
        },
        transaction: {
          repository: { lockOperation: async () => undefined },
          walletOperationByKey: async () => undefined,
          postWalletOperation,
          findByIdReceipt: async ({ id }: { id: string }) =>
            ledger.find((row) => row.id === id),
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
        },
        lockBankQuote: async (id: string) => quotes.get(id),
        acceptBankQuote,
      }),
      ordersToBillingModuleTransactions: {
        acceptedBankQuotes: async () => [],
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
    schedule(at: Date) {
      fundingStartsAt = at;
    },
    reassign(walletId: string, role = fundingRole) {
      fundingWalletId = walletId;
      fundingRole = role;
    },
    replaceOnConfirmation(role: string) {
      pendingAssignment = { role, walletId: randomUUID() };
    },
    ledger,
    acceptedReceipt: (id: string) => quotes.get(id)?.receiptId,
  };
}

it("rejects confirmation when the recipient is replaced in either Store settlement role", async () => {
  const f = fixture();
  const { fundingStoreId: storeId, recipientWalletId } = f.request;
  const quote = await f.bank.quote(f.request);
  expect(quote.fundingStoreId).toBe(storeId);

  for (const role of ["work-funding", "revenue"]) {
    f.reassign(recipientWalletId, role);
    f.replaceOnConfirmation(role);
    await expect(
      f.bank.confirm(f.quoteForConfirmation(quote.id)),
    ).rejects.toThrow("not an active Store settlement wallet");
    await expect(f.bank.quote(f.request)).rejects.toThrow(
      "not an active Store settlement wallet",
    );
  }
  expect(f.ledger).toEqual([]);
  expect(f.acceptedReceipt(quote.id)).toBeNull();
  await expect(
    f.bank.quote({ ...f.request, fundingStoreId: undefined }),
  ).resolves.toMatchObject({ recipientWalletId });
});

it("rejects a recipient assignment that has not started yet", async () => {
  const f = fixture();
  const quote = await f.bank.quote(f.request);
  f.schedule(new Date(Date.now() + 60_000));
  await expect(f.bank.quote(f.request)).rejects.toThrow(
    "not an active Store settlement wallet",
  );
  await expect(
    f.bank.confirm(f.quoteForConfirmation(quote.id)),
  ).rejects.toThrow("not an active Store settlement wallet");
  expect(f.ledger).toEqual([]);
});

it("confirms a renewed assignment for the original recipient and replays its receipt after reassignment", async () => {
  const f = fixture();
  const quote = await f.bank.quote(f.request);
  const command = f.quoteForConfirmation(quote.id);
  f.reassign(f.request.recipientWalletId, "revenue");

  const original = await f.bank.confirm(command);
  expect(original.receipt).toMatchObject({
    operationKey: command.operationKey,
    recipientWalletId: f.request.recipientWalletId,
  });
  expect(f.acceptedReceipt(quote.id)).toBe(original.receipt.id);

  f.reassign(randomUUID());
  await expect(f.bank.confirm(command)).resolves.toEqual(original);
  expect(f.ledger).toEqual([original.receipt]);
  expect(f.acceptedReceipt(quote.id)).toBe(original.receipt.id);
});
