import { TransactionStatement } from "../startup/statement";
import { WalletReads, type IWalletOperationPage } from "./wallet-reads";
import Decimal from "decimal.js";
import type { IModel as Currency } from "@sps/billing/models/currency/sdk/model";
import { createService as createBalances } from "@sps/billing/relations/wallets-to-currencies/backend/app/api/src/lib/bootstrap";
import { createService as createParties } from "@sps/billing/relations/transactions-to-wallets/backend/app/api/src/lib/bootstrap";
import { createService as createDenominations } from "@sps/billing/relations/transactions-to-currencies/backend/app/api/src/lib/bootstrap";
import { createService as createLinks } from "@sps/billing/relations/transactions-to-transactions/backend/app/api/src/lib/bootstrap";
import type {
  IEntryTerms,
  IInsertSchema,
  IModel,
  IModelPopulate,
  ITransactionReceipt,
  IWalletPosting,
  IWalletHistoryOperation,
  IWalletOperationType,
} from "@sps/billing/models/transaction/sdk/model";
import { currencyPrecision } from "@sps/shared-utils";
import { createService as createCurrency } from "@sps/billing/models/currency/backend/app/api/src/lib/bootstrap";
import { WalletPosting } from "../startup/wallet-posting";
import { WalletReceipt } from "../startup/wallet-receipt";
import { inject, injectable } from "inversify";
import {
  CRUDService,
  DI,
  type IAppAssembly,
  type FindServiceProps,
  withConsistencySnapshot,
} from "@sps/shared-backend-api";
import { Repository } from "../../repository";

const Money = Decimal.clone({ precision: 96 });

export interface IProviderIdentification {
  paymentId: string;
  chargeId?: string;
  balanceTransactionId?: string;
}

export interface IProviderCharge extends IProviderIdentification {
  provider: string;
  currency: string;
  amount: string;
}

export interface IProviderApplication extends Partial<IProviderIdentification> {
  invoicePaymentId: string;
  amount: string;
  currency: string;
}

export interface IProviderPayment {
  invoiceId: string;
  currencyId: string;
  amount: string;
  provider: string;
  confirmation?: IProviderIdentification;
  providerPayments?: IProviderApplication[];
}

export interface IWalletCheckout {
  invoiceId: string;
  paymentIntentId: string;
  amount: string;
}

type WalletSettlementReceipt = Pick<
  ITransactionReceipt,
  "id" | "currencyId" | "amount"
>;

export interface IInvoiceSettlement {
  attachWallet(
    receipt: WalletSettlementReceipt,
    invoice?: { invoiceId: string } | IWalletCheckout,
  ): Promise<void>;
  enrichProviderPayment(input: IProviderCharge): Promise<void>;
  recordProviderPayment(input: IProviderPayment): Promise<ITransactionReceipt>;
}

interface IDenominatedTransaction {
  data: IInsertSchema;
  currencyId: string;
  precision?: number;
}

interface IFinancialRecord {
  data: Omit<
    IInsertSchema,
    | "chargeLabel"
    | "currencyId"
    | "kind"
    | "operationType"
    | "operationKey"
    | "providerConfirmation"
    | "provider"
    | "providerInvoicePaymentId"
    | "providerChargeId"
    | "providerBalanceTransactionId"
  > & {
    currencyId: string;
    kind: Extract<
      IInsertSchema["kind"],
      "reserve" | "transfer" | "allocation" | "charge"
    >;
  };
  precision?: number;
}

@injectable()
export class Service extends CRUDService<IModel> {
  private assertOrdinaryWrite(data: Record<string, unknown>) {
    if (data.kind === "entry")
      throw new Error("Permission error. Use a transaction entry operation");
  }
  protected override async insert(data: Record<string, unknown>) {
    this.assertOrdinaryWrite(data);
    return super.insert(data);
  }
  override async update(props: { id: string; data: Partial<IModel> }) {
    this.assertOrdinaryWrite(props.data);
    return super.update(props);
  }

  protected override async beforeLifecycleChange() {
    throw new Error(
      "Conflict error. Financial ledger entries cannot be removed or restored",
    );
  }

  // Archived financial entries still contribute to the invoice total.
  private get walletReads() {
    return new WalletReads(this, this.appAssembly);
  }
  ledgerProjection(alias: string) {
    return this.selectProjection(alias, undefined, true);
  }

  async assertUnusedAccount(endpoint: "currencyId" | "walletId", id: string) {
    if (await this.walletReads.hasAccountHistory(endpoint, id)) {
      throw new Error(
        "Conflict error. Existing ledger entries or balances prevent removal",
      );
    }
  }

  declare repository: Repository;

  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }

  async statement(
    ownedIds: string[],
    walletIds: string[],
    candidateId?: string,
  ) {
    const links = createLinks(this.appAssembly);
    const currencies = createCurrency(this.appAssembly);
    const denominations = createDenominations(this.appAssembly);
    const [transfers, entries, edges] = await Promise.all([
      createParties(this.appAssembly).plannedTransfers(ownedIds),
      this.repository.entries(ownedIds),
      links.entryLinks(ownedIds),
    ]);
    const owned = new Set(entries.map((row) => row.id));
    const requested = [
      ...new Set(
        [
          ...edges.map((edge) => edge.sourceTransactionId),
          ...(candidateId ? [candidateId] : []),
        ].filter((id) => !owned.has(id)),
      ),
    ];
    const byIds = (column: string, value: string[]): FindServiceProps => ({
      params: { filters: { and: [{ column, method: "inArray", value }] } },
    });
    const parties =
      requested.length && walletIds.length
        ? await createParties(this.appAssembly).find({
            params: {
              filters: {
                and: [
                  {
                    column: "transactionId",
                    method: "inArray",
                    value: requested,
                  },
                  { column: "walletId", method: "inArray", value: walletIds },
                ],
              },
            },
          })
        : [];
    const directions = new Map<string, IEntryTerms["direction"]>();
    for (const party of parties) {
      if (party.variant === "sender")
        directions.set(party.transactionId, "expense");
      if (party.variant === "recipient" && !directions.has(party.transactionId))
        directions.set(party.transactionId, "income");
    }
    const posted = directions.size
      ? (await this.find(byIds("id", [...directions.keys()]))).filter(
          (row) =>
            row.state === "posted" &&
            (row.kind === "transfer" || row.kind === "movement"),
        )
      : [];
    const rows = [...entries, ...posted];
    const units = await denominations.entryLinks(rows.map((row) => row.id));
    const legacy = [
      ...new Set(
        units
          .filter((unit) => unit.precision === null)
          .map((unit) => unit.currencyId),
      ),
    ];
    const digits = new Map(
      (legacy.length ? await currencies.find(byIds("id", legacy)) : []).map(
        (row) => [row.id, currencyPrecision(row)],
      ),
    );
    const byTransaction = new Map<string, (typeof units)[number]>();
    for (const unit of units) {
      if (
        unit.variant !== "denomination" ||
        byTransaction.has(unit.transactionId)
      )
        throw new Error("Configuration error. Ambiguous denomination");
      byTransaction.set(unit.transactionId, unit);
    }
    const records = rows.map((row) => {
      const unit = byTransaction.get(row.id);
      if (!unit) throw new Error("Configuration error. Missing denomination");
      const precision = unit.precision ?? digits.get(unit.currencyId);
      const direction = row.direction ?? directions.get(row.id);
      if (
        precision === undefined ||
        !direction ||
        row.state === "held" ||
        row.state === "released" ||
        row.state === "settled"
      )
        throw new Error("Configuration error. Invalid transaction entry");
      return {
        id: row.id,
        state: row.state,
        ...(transfers.has(row.id) && { transfer: transfers.get(row.id) }),
        amount: new Money(row.amount).toFixed(),
        currencyId: unit.currencyId,
        precision,
        direction,
        purpose: row.purpose,
        createdAt: row.createdAt.toISOString(),
        eventAt: (row.eventAt ?? row.createdAt).toISOString(),
        eventDate: row.eventDate ?? row.createdAt.toISOString().slice(0, 10),
      };
    });
    return new TransactionStatement(records, edges, links, this);
  }

  async insertEntry(terms: IEntryTerms, state: "planned" | "recorded") {
    const { currencyId, eventAt, direction, purpose, amount } = terms;
    const eventTime = new Date(eventAt);
    // PostgreSQL normalizes timestamptz. Keep the day in the original offset for plan variances.
    const eventDate = eventAt.slice(0, 10);
    const currencies = createCurrency(this.appAssembly);
    return this.repository.atomic(async () => {
      const currency = await currencies.readForPosting(currencyId);
      if (!currency) throw new Error("Validation error. Unknown currency");
      const precision = currencyPrecision(currency);
      TransactionStatement.amount(amount, precision);
      const row = await this.repository.insert({
        kind: "entry",
        state,
        eventAt: eventTime,
        eventDate,
        direction,
        purpose,
        amount,
      });
      if (terms.transfer) {
        const { senderWalletId, recipientWalletId } = terms.transfer;
        if (
          state !== "planned" ||
          direction !== "expense" ||
          senderWalletId === recipientWalletId
        )
          throw new Error("Validation error. Invalid planned transfer");
        await createParties(this.appAssembly).attachPlan(
          row.id,
          senderWalletId,
          recipientWalletId,
        );
      }
      await createDenominations(this.appAssembly).denominateEntry(
        row.id,
        currencyId,
        precision,
      );
      return {
        id: row.id,
        state,
        amount,
        currencyId,
        eventAt: eventTime.toISOString(),
        eventDate,
        direction,
        purpose,
        precision,
        createdAt: row.createdAt.toISOString(),
      };
    });
  }

  finishPlan(id: string, state: "done" | "cancelled") {
    return this.repository.finishPlan(id, state);
  }

  private get walletReceipt() {
    return new WalletReceipt(
      this.repository,
      createDenominations(this.appAssembly),
      createLinks(this.appAssembly),
      createParties(this.appAssembly),
    );
  }

  readReceipts(rows: IModel[]) {
    return this.walletReceipt.read(rows);
  }

  async findReceipt(props?: FindServiceProps) {
    return withConsistencySnapshot(async () => {
      const rows = await this.find(props);
      return this.readReceipts(rows);
    });
  }

  async findByIdReceipt(props: { id: string }) {
    return withConsistencySnapshot(async () => {
      const row = await this.findById(props);
      if (!row) {
        return null;
      }
      const [record] = await this.readReceipts([row]);
      return record;
    });
  }

  protected async populateRows(rows: IModel[]): Promise<IModelPopulate[]> {
    if (!rows.length) {
      return [];
    }
    const inIds = (column: string, value: string[]): FindServiceProps => ({
      params: { filters: { and: [{ column, method: "inArray", value }] } },
    });
    const ids = rows.map(({ id }) => id);
    const links = createLinks(this.appAssembly);
    const [outgoing, incoming] = await Promise.all([
      links.find(inIds("sourceTransactionId", ids)),
      links.find(inIds("targetTransactionId", ids)),
    ]);
    const transactionLinks = [
      ...new Map(
        [...outgoing, ...incoming].map((link) => [link.id, link]),
      ).values(),
    ];
    const relatedIds = [
      ...new Set(
        transactionLinks.flatMap((link) => [
          link.sourceTransactionId,
          link.targetTransactionId,
        ]),
      ),
    ];
    const rootIds = new Set(ids);
    const childIds = relatedIds.filter((id) => !rootIds.has(id));
    const allIds = [...ids, ...childIds];
    const [children, walletLinks, currencyLinks] = await Promise.all([
      childIds.length ? this.find(inIds("id", childIds)) : [],
      createParties(this.appAssembly).find(inIds("transactionId", allIds)),
      createDenominations(this.appAssembly).find(
        inIds("transactionId", allIds),
      ),
    ]);
    const currencyIds = [
      ...new Set(currencyLinks.map(({ currencyId }) => currencyId)),
    ];
    const currencies = currencyIds.length
      ? await createCurrency(this.appAssembly).find(inIds("id", currencyIds))
      : [];
    const transactions = [...rows, ...children];
    return rows.map((row) => {
      const transactionsToTransactions = transactionLinks.filter(
        (link) =>
          link.sourceTransactionId === row.id ||
          link.targetTransactionId === row.id,
      );
      const adjacentIds = new Set(
        transactionsToTransactions.flatMap((link) => [
          link.sourceTransactionId,
          link.targetTransactionId,
        ]),
      );
      adjacentIds.add(row.id);
      const transactionsToWallets = walletLinks.filter((link) =>
        adjacentIds.has(link.transactionId),
      );
      const transactionsToCurrencies = currencyLinks.filter((link) =>
        adjacentIds.has(link.transactionId),
      );
      const relatedCurrencyIds = new Set(
        transactionsToCurrencies.map(({ currencyId }) => currencyId),
      );
      adjacentIds.delete(row.id);
      return {
        ...row,
        transactionsToWallets,
        transactionsToCurrencies,
        currencies: currencies.filter(({ id }) => relatedCurrencyIds.has(id)),
        transactionsToTransactions,
        transactions: transactions.filter(({ id }) => adjacentIds.has(id)),
      };
    });
  }

  async findPopulate(props?: FindServiceProps): Promise<IModelPopulate[]> {
    return withConsistencySnapshot(async () => {
      const rows = await this.find(props);
      return this.populateRows(rows);
    });
  }

  async findByIdPopulate(props: {
    id: string;
  }): Promise<IModelPopulate | null> {
    return withConsistencySnapshot(async () => {
      const row = await this.findById(props);
      if (!row) {
        return null;
      }
      const [record] = await this.populateRows([row]);
      return record;
    });
  }

  async insertDenominated({
    data,
    currencyId,
    precision,
  }: IDenominatedTransaction) {
    this.assertOrdinaryWrite(data);
    return this.repository.atomic(async () => {
      const row = await this.repository.insert({ ...data });
      await createDenominations(this.appAssembly).create({
        data: {
          transactionId: row.id,
          currencyId,
          variant: "denomination",
          precision,
        },
      });
      return row;
    });
  }

  async createFinancialRecord({ data, precision }: IFinancialRecord) {
    const { currencyId, ...fields } = data;
    if (
      fields.kind === "charge" &&
      (fields.purpose !== "customer-work-payment" ||
        !new Money(fields.amount).isZero())
    ) {
      throw new Error(
        "Validation error. A standalone work charge must be zero",
      );
    }
    return this.repository.atomic(async () => {
      const row = await this.insertDenominated({
        data: fields,
        currencyId,
        precision,
      });
      if (fields.kind === "transfer" || fields.kind === "charge") {
        await this.settlement.attachWallet({
          id: row.id,
          currencyId,
          amount: row.amount,
        });
      }
      const [record] = await this.readReceipts([row]);
      return record;
    });
  }

  async updateReservation(props: {
    id: string;
    data: Pick<
      Partial<IModel>,
      "state" | "advanceAmount" | "workAmount" | "providerAmount"
    >;
  }) {
    return this.repository.atomic(async () => {
      const { state, advanceAmount, workAmount, providerAmount } = props.data;
      const row = await this.repository.consumeFirstByField(
        "id",
        props.id,
        { state, advanceAmount, workAmount, providerAmount },
        {
          and: [
            { column: "kind", method: "eq", value: "reserve" },
            { column: "state", method: "eq", value: "held" },
          ],
        },
      );
      if (!row) {
        throw new Error(
          "Conflict error. Only held Billing reservations can change",
        );
      }
      const [record] = await this.readReceipts([row]);
      return record;
    });
  }

  private resolveSettlement?: (assembly: IAppAssembly) => IInvoiceSettlement;

  configureInvoiceSettlement(
    resolve: (assembly: IAppAssembly) => IInvoiceSettlement,
  ) {
    this.resolveSettlement = resolve;
  }

  private get settlement() {
    if (!this.resolveSettlement) {
      throw new Error(
        "Configuration error. Missing invoice settlement service",
      );
    }
    return this.resolveSettlement(this.appAssembly);
  }

  enrichProviderPayment(input: IProviderCharge) {
    return this.settlement.enrichProviderPayment(input);
  }

  recordProviderPayment(input: IProviderPayment): Promise<ITransactionReceipt> {
    return this.settlement.recordProviderPayment(input);
  }

  protected get walletPostingService() {
    return new WalletPosting(
      this,
      createBalances(this.appAssembly),
      createParties(this.appAssembly),
      createLinks(this.appAssembly),
    );
  }

  creditExternal(
    input: {
      walletId: string;
      currencyId: string;
      amount: string;
      operationKey: string;
      purpose: string;
    },
    invoice?: { invoiceId: string },
  ) {
    return this.repository.atomic(async () => {
      const receipt = await this.walletPostingService.creditExternal(input);
      await this.settlement.attachWallet(receipt, invoice);
      return receipt;
    });
  }

  postWalletOperation(input: IWalletPosting, invoice?: IWalletCheckout) {
    return this.repository.atomic(async () => {
      const receipt = await this.walletPostingService.post(input);
      await this.settlement.attachWallet(receipt, invoice);
      return receipt;
    });
  }

  async walletOperationByKey(
    senderWalletId: string,
    kind: IWalletOperationType,
    key: string,
  ) {
    if (kind === "deposit") {
      const row = await this.externalCreditByKey(key);
      if (row?.walletPosting?.recipientWalletId === senderWalletId) {
        return row;
      }
      return undefined;
    }
    return withConsistencySnapshot(async () => {
      const row = await this.walletReads.walletOperationByKey(
        senderWalletId,
        kind,
        key,
      );
      if (!row) {
        return undefined;
      }
      const [record] = await this.readReceipts([row]);
      return record;
    });
  }

  availableBalance(walletId: string, currencyId: string) {
    return withConsistencySnapshot(() =>
      this.walletPostingService.availableBalance(walletId, currencyId),
    );
  }

  async externalCreditByKey(key: string) {
    const [record] = await this.findReceipt({
      params: {
        filters: {
          and: [
            { column: "operationType", method: "eq", value: "deposit" },
            { column: "operationKey", method: "eq", value: key },
          ],
        },
        limit: 1,
      },
    });
    return record;
  }

  private async walletOperationPage(
    walletIds: string[],
    params?: IWalletOperationPage,
  ) {
    const limit = Math.max(1, Math.min(100, params?.limit ?? 50));
    const rows = await this.walletReads.walletOperationRows(
      walletIds,
      limit + 1,
      params,
    );
    return {
      rows: rows.slice(0, limit),
      nextCursor: rows.length > limit ? rows[limit - 1].id : null,
    };
  }

  async listWalletOperations(
    walletIds: string[],
    params?: IWalletOperationPage,
  ) {
    if (!walletIds.length) {
      return { items: [], nextCursor: null };
    }
    return withConsistencySnapshot(async () => {
      const page = await this.walletOperationPage(walletIds, params);
      const items = await this.walletReceipt.history(page.rows);
      return { items, nextCursor: page.nextCursor };
    });
  }

  async listWalletTransactionsPopulate(
    walletId: string,
    params?: { before?: string; limit?: number },
  ): Promise<{ items: IModelPopulate[]; nextCursor: string | null }> {
    return withConsistencySnapshot(async () => {
      const page = await this.walletOperationPage([walletId], params);
      const items = await this.populateRows(page.rows);
      return { items, nextCursor: page.nextCursor };
    });
  }

  async listWalletHistory(
    walletId: string,
    params?: { before?: string; limit?: number },
  ): Promise<{ items: IWalletHistoryOperation[]; nextCursor: string | null }> {
    return withConsistencySnapshot(async () => {
      const page = await this.walletOperationPage([walletId], params);
      const items = await this.walletReceipt.walletHistory(page.rows, walletId);
      return { items, nextCursor: page.nextCursor };
    });
  }

  private async holds(params: Parameters<WalletReads["heldRows"]>[0]) {
    const rows = await this.walletReads.heldRows(params);
    const holds = await this.walletReceipt.holds(rows);
    return holds.map((hold) => ({
      ...hold,
      amount: new Money(hold.amount),
      advanceAmount: new Money(hold.advanceAmount),
    }));
  }

  async checkPolicyHolds(
    walletId: string,
    currencies: Pick<Currency, "id" | "slug" | "minorUnitDigits">[],
  ) {
    const allowed = new Map(
      currencies.map((currency) => [currency.id, currencyPrecision(currency)]),
    );
    const holds = await this.holds({ walletId });
    for (const hold of holds) {
      const precision = allowed.get(hold.currencyId);
      if (precision === undefined) {
        throw new Error(
          "Conflict error. Wallet currency still has a balance or open obligation",
        );
      }
      if (
        Math.max(hold.precision, hold.amount.dp(), hold.advanceAmount.dp()) >
        precision
      ) {
        throw new Error(
          "Conflict error. Open wallet obligation exceeds currency precision",
        );
      }
    }
  }

  async checkCurrencyPrecision(currencyId: string, digits: number) {
    const holds = await this.holds({ currencyId });
    if (
      holds.some(
        (hold) =>
          Math.max(hold.precision, hold.amount.dp(), hold.advanceAmount.dp()) >
          digits,
      )
    ) {
      throw new Error(
        "Conflict error. Open wallet obligation exceeds currency precision",
      );
    }
  }

  async obligations(walletId: string, currencyId: string) {
    const holds = await this.holds({ walletId, currencyId });
    let held = new Money(0);
    for (const hold of holds) {
      if (hold.senderWalletId === walletId) {
        held = held.plus(hold.amount).minus(hold.advanceAmount);
      } else if (hold.advanceRecipientWalletId === walletId) {
        held = held.plus(hold.advanceAmount);
      }
    }
    return { held: held.toFixed() };
  }
}
