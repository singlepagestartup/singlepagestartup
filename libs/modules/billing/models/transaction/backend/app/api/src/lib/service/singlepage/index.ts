import Decimal from "decimal.js";
import type { IModel as Currency } from "@sps/billing/models/currency/sdk/model";
import { createService as createBalances } from "@sps/billing/relations/wallets-to-currencies/backend/app/api/src/lib/bootstrap";
import { createService as createParties } from "@sps/billing/relations/transactions-to-wallets/backend/app/api/src/lib/bootstrap";
import { createService as createDenominations } from "@sps/billing/relations/transactions-to-currencies/backend/app/api/src/lib/bootstrap";
import { createService as createLinks } from "@sps/billing/relations/transactions-to-transactions/backend/app/api/src/lib/bootstrap";
import type {
  IInsertSchema,
  ITransactionDetails,
  IWalletPosting,
  IWalletOperation,
  IWalletOperationType,
} from "@sps/billing/models/transaction/sdk/model";
import type { ISelectSchema } from "@sps/billing/models/transaction/backend/repository/database";
import { currencyPrecision } from "@sps/shared-utils";
import { createService as createInvoiceTransactions } from "@sps/billing/relations/invoices-to-transactions/backend/app/api/src/lib/bootstrap";
import { createService as createInvoices } from "@sps/billing/models/invoice/backend/app/api/src/lib/bootstrap";
import {
  WalletInvoices,
  type IWalletCheckout,
} from "../startup/wallet-invoices";
import { createService as createCurrency } from "@sps/billing/models/currency/backend/app/api/src/lib/bootstrap";
import {
  ProviderPayments,
  type IProviderPayment,
  type IProviderCharge,
} from "../startup/provider-payments";
import { WalletPosting } from "../startup/wallet-posting";
import { WalletReceipt } from "../startup/wallet-receipt";
import { inject, injectable } from "inversify";
import {
  CRUDService,
  DI,
  type FindServiceProps,
  withConsistencySnapshot,
} from "@sps/shared-backend-api";
import { Repository } from "../../repository";

const Money = Decimal.clone({ precision: 96 });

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
export class Service extends CRUDService<ITransactionDetails> {
  records() {
    return new CRUDService<ITransactionDetails>(
      this.repository,
    ).withAppAssembly(this.appAssembly);
  }

  declare repository: Repository;

  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }

  private get walletReceipt() {
    return new WalletReceipt(
      this.repository,
      createDenominations(this.appAssembly),
      createLinks(this.appAssembly),
      createParties(this.appAssembly),
    );
  }

  readRecords(rows: ISelectSchema[]) {
    return this.walletReceipt.read(rows);
  }

  override async find(props?: FindServiceProps) {
    return withConsistencySnapshot(async () => {
      const rows = await this.repository.find(props);
      return this.readRecords(rows);
    });
  }

  override async findById(props: { id: string }) {
    return withConsistencySnapshot(async () => {
      const row = await this.repository.findFirstByField("id", props.id);
      if (!row) {
        return null;
      }
      const [record] = await this.readRecords([row]);
      return record;
    });
  }

  protected override async insert(): Promise<ITransactionDetails> {
    throw new Error("Validation error. Use the Billing transaction operation");
  }

  override async delete(): Promise<ITransactionDetails> {
    throw new Error("Conflict error. Billing transactions cannot be deleted");
  }

  async insertDenominated({
    data,
    currencyId,
    precision,
  }: IDenominatedTransaction) {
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
        await this.walletInvoices.attachWallet({
          id: row.id,
          currencyId,
          amount: row.amount,
        });
      }
      const [record] = await this.readRecords([row]);
      return record;
    });
  }

  override async update(props: {
    id: string;
    data: Partial<ITransactionDetails> &
      Pick<Partial<IInsertSchema>, "workAmount" | "providerAmount">;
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
      const [record] = await this.readRecords([row]);
      return record;
    });
  }

  private get walletInvoices() {
    return new WalletInvoices(
      this,
      createInvoices(this.appAssembly),
      createInvoiceTransactions(this.appAssembly),
      async (input) => {
        const { createService } =
          await import("@sps/billing/models/payment-intent/backend/app/api/src/lib/bootstrap");
        return createService(this.appAssembly).recordWalletPayment(input);
      },
    );
  }

  private get providerPayments() {
    return new ProviderPayments(
      this,
      createInvoices(this.appAssembly),
      createInvoiceTransactions(this.appAssembly),
      createCurrency(this.appAssembly),
    );
  }

  enrichProviderPayment(input: IProviderCharge) {
    return this.providerPayments.enrich(input);
  }

  recordProviderPayment(input: IProviderPayment): Promise<ITransactionDetails> {
    return this.providerPayments.record(input);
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
      await this.walletInvoices.attachWallet(receipt, invoice);
      return receipt;
    });
  }

  postWalletOperation(input: IWalletPosting, invoice?: IWalletCheckout) {
    return this.repository.atomic(async () => {
      const receipt = await this.walletPostingService.post(input);
      await this.walletInvoices.attachWallet(receipt, invoice);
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
      const row = await this.repository.walletOperationByKey(
        senderWalletId,
        kind,
        key,
      );
      if (!row) {
        return undefined;
      }
      const [record] = await this.readRecords([row]);
      return record;
    });
  }

  availableBalance(walletId: string, currencyId: string) {
    return withConsistencySnapshot(() =>
      this.walletPostingService.availableBalance(walletId, currencyId),
    );
  }

  async externalCreditByKey(key: string) {
    const [record] = await this.find({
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
    params?: { before?: string; limit?: number },
  ) {
    const limit = Math.max(1, Math.min(100, params?.limit ?? 50));
    const rows = await this.repository.walletOperationRows(
      walletIds,
      limit + 1,
      params?.before,
    );
    return {
      rows: rows.slice(0, limit),
      nextCursor: rows.length > limit ? rows[limit - 1].id : null,
    };
  }

  async listWalletOperations(
    walletIds: string[],
    params?: { before?: string; limit?: number },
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

  async listWalletOperationsPopulate(
    walletId: string,
    params?: { before?: string; limit?: number },
  ): Promise<{ items: IWalletOperation[]; nextCursor: string | null }> {
    return withConsistencySnapshot(async () => {
      const page = await this.walletOperationPage([walletId], params);
      const items = await this.walletReceipt.walletHistory(page.rows, walletId);
      return { items, nextCursor: page.nextCursor };
    });
  }

  private async holds(params: Parameters<Repository["heldRows"]>[0]) {
    const rows = await this.repository.heldRows(params);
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
