import Decimal from "decimal.js";
import { consistencyContext } from "@sps/shared-backend-api";
import type { Service as Transactions } from "./index";
import type { Service as Invoices } from "@sps/billing/models/invoice/backend/app/api/src/lib/service";
import type { Service as InvoiceTransactions } from "@sps/billing/relations/invoices-to-transactions/backend/app/api/src/lib/service";
import type { Service as Currencies } from "@sps/billing/models/currency/backend/app/api/src/lib/service";
import type { ITransactionReceipt } from "@sps/billing/models/transaction/sdk/model";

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

export class ProviderPayments {
  constructor(
    private readonly transactions: Transactions,
    private readonly invoices: Invoices,
    private readonly links: InvoiceTransactions,
    private readonly currencies: Currencies,
  ) {}

  private byPaymentId(provider: string, paymentId: string) {
    return this.transactions.findReceipt({
      params: {
        filters: {
          and: [
            { column: "provider", method: "eq", value: provider },
            { column: "providerConfirmation", method: "eq", value: paymentId },
            {
              column: "kind",
              method: "inArray",
              value: ["payment", "payment-application"],
            },
          ],
        },
      },
    });
  }

  private async identify(
    record: ITransactionReceipt,
    details: Partial<IProviderIdentification>,
  ) {
    const ids = {
      providerConfirmation: details.paymentId,
      providerChargeId: details.chargeId,
      providerBalanceTransactionId: details.balanceTransactionId,
    };
    let changed = false;
    for (const key of Object.keys(ids) as (keyof typeof ids)[]) {
      const value = ids[key];
      if (value !== undefined && value !== record[key]) {
        if (record[key] != null || !value.trim()) {
          throw new Error("Conflict error. Provider payment identity changed");
        }
        changed = true;
      }
    }
    if (!changed) {
      return record;
    }
    const updated = await this.transactions.repository.consumeFirstByField(
      "id",
      record.id,
      ids,
    );
    if (!updated) {
      throw new Error("Conflict error. Confirmed payment disappeared");
    }
    const [result] = await this.transactions.readReceipts([updated]);
    return result;
  }

  async enrich(input: IProviderCharge) {
    return this.transactions.repository.atomic(async () => {
      await this.transactions.repository.lockOperation(
        input.provider,
        "provider-payment",
        input.paymentId,
      );
      const records = await this.byPaymentId(input.provider, input.paymentId);
      const captured = new Money(input.amount);
      const allocated = records
        .filter((row) => row.kind === "payment-application")
        .reduce((sum, row) => sum.plus(row.amount), new Money(0));
      if (
        !captured.isFinite() ||
        captured.lt(allocated) ||
        records.some(
          (row) => row.kind === "payment" && !captured.eq(row.amount),
        )
      ) {
        throw new Error(
          "Conflict error. Captured amount differs from the confirmed provider payment",
        );
      }
      for (const row of records) {
        const currency = await this.currencies.findById({ id: row.currencyId });
        if (currency?.slug.toLowerCase() !== input.currency.toLowerCase()) {
          throw new Error(
            "Conflict error. Confirmed currency differs from the invoice",
          );
        }
        await this.identify(row, input);
      }
    });
  }

  private async save(
    input: IProviderPayment,
    kind: "payment" | "payment-application",
    amount: string,
    details: Partial<IProviderIdentification>,
    existingId?: string,
    invoicePaymentId?: string,
  ) {
    if (existingId) {
      const record = await this.transactions.findByIdReceipt({
        id: existingId,
      });
      if (
        !record ||
        record.kind !== kind ||
        record.provider !== input.provider ||
        record.currencyId !== input.currencyId ||
        !new Money(record.amount).eq(amount)
      ) {
        throw new Error(
          "Conflict error. Confirmed invoice payment terms changed",
        );
      }
      return this.identify(record, details);
    }
    const row = await this.transactions.insertDenominated({
      currencyId: input.currencyId,
      data: {
        kind,
        state: "posted",
        purpose:
          kind === "payment"
            ? "invoice-payment"
            : "invoice-payment-application",
        provider: input.provider,
        amount,
        providerInvoicePaymentId: invoicePaymentId,
        providerConfirmation: details.paymentId,
        providerChargeId: details.chargeId,
        providerBalanceTransactionId: details.balanceTransactionId,
      },
    });
    await this.links.create({
      data: {
        invoiceId: input.invoiceId,
        transactionId: row.id,
        variant: kind === "payment" ? "payment" : "provider-payment",
      },
    });
    const [record] = await this.transactions.readReceipts([row]);
    return record;
  }

  async record(input: IProviderPayment): Promise<ITransactionReceipt> {
    if (!consistencyContext.getStore()?.database) {
      throw new Error(
        "Conflict error. Provider payments require an atomic invoice settlement",
      );
    }
    await this.invoices.lockForSettlement(input.invoiceId);
    const invoice = await this.invoices.findById({ id: input.invoiceId });
    const amount = new Money(input.amount);
    const exactAmount = await this.invoices.walletAmount(input.invoiceId);
    if (
      invoice?.status !== "paid" ||
      invoice.provider !== input.provider ||
      input.provider === "wallet" ||
      !exactAmount ||
      !amount.eq(exactAmount)
    ) {
      throw new Error(
        "Conflict error. Provider payment differs from the paid invoice",
      );
    }

    const applications = [...(input.providerPayments ?? [])].sort((a, b) =>
      a.invoicePaymentId.localeCompare(b.invoicePaymentId),
    );
    const applicationIds = new Set<string>();
    const paymentIds = new Set<string>();
    let applied = new Money(0);
    for (const item of applications) {
      const share = new Money(item.amount);
      if (
        !item.invoicePaymentId.trim() ||
        applicationIds.has(item.invoicePaymentId) ||
        !share.isFinite() ||
        share.lte(0) ||
        share.dp() > 18
      ) {
        throw new Error(
          "Conflict error. Invalid provider invoice payment application",
        );
      }
      applicationIds.add(item.invoicePaymentId);
      applied = applied.plus(share);
      if (item.paymentId !== undefined) {
        paymentIds.add(item.paymentId);
      }
    }
    const fullPayment = input.confirmation?.paymentId;
    if (
      applied.gt(amount) ||
      (fullPayment &&
        applications.length &&
        (applications.length !== 1 ||
          applications[0].paymentId !== fullPayment ||
          !applied.eq(amount)))
    ) {
      throw new Error(
        "Conflict error. Provider payment applications differ from the invoice",
      );
    }
    if (input.confirmation) {
      paymentIds.add(input.confirmation.paymentId);
    }
    const linked = await this.links.payment(input.invoiceId);
    const parts = await this.links.find({
      params: {
        filters: {
          and: [
            { column: "invoiceId", method: "eq", value: input.invoiceId },
            { column: "variant", method: "eq", value: "provider-payment" },
          ],
        },
      },
    });
    const localIds = new Set(parts.map((part) => part.transactionId));
    if (linked) {
      localIds.add(linked.transactionId);
    }
    for (const id of [...paymentIds].sort()) {
      if (!id.trim()) {
        throw new Error("Validation error. Provider payment ID is empty");
      }
      await this.transactions.repository.lockOperation(
        input.provider,
        "provider-payment",
        id,
      );
      const uses = await this.byPaymentId(input.provider, id);
      if (
        uses.some(
          (row) =>
            !localIds.has(row.id) &&
            (id === fullPayment || row.kind === "payment"),
        )
      ) {
        throw new Error(
          "Conflict error. Provider payment already belongs to another invoice",
        );
      }
    }
    const existing = parts.length
      ? await this.transactions.findReceipt({
          params: {
            filters: {
              and: [
                {
                  column: "id",
                  method: "inArray",
                  value: parts.map((part) => part.transactionId),
                },
              ],
            },
          },
        })
      : [];
    if (
      input.providerPayments &&
      existing.some(
        (row) =>
          !row.providerInvoicePaymentId ||
          !applicationIds.has(row.providerInvoicePaymentId),
      )
    ) {
      throw new Error(
        "Conflict error. Confirmed invoice payment applications changed",
      );
    }
    const main = await this.save(
      input,
      "payment",
      input.amount,
      input.confirmation ?? {},
      linked?.transactionId,
    );
    if (
      input.providerPayments &&
      main.providerConfirmation &&
      (applications.length !== 1 ||
        applications[0].paymentId !== main.providerConfirmation ||
        !applied.eq(amount))
    ) {
      throw new Error(
        "Conflict error. Confirmed invoice payment applications changed",
      );
    }
    for (const item of applications) {
      await this.transactions.repository.lockOperation(
        input.provider,
        "provider-application",
        item.invoicePaymentId,
      );
      const uses = await this.transactions.repository.find({
        params: {
          filters: {
            and: [
              { column: "provider", method: "eq", value: input.provider },
              {
                column: "providerInvoicePaymentId",
                method: "eq",
                value: item.invoicePaymentId,
              },
            ],
          },
        },
      });
      if (uses.length > 1 || (uses[0] && !localIds.has(uses[0].id))) {
        throw new Error(
          "Conflict error. Provider application belongs to another invoice",
        );
      }
      await this.save(
        input,
        "payment-application",
        item.amount,
        item,
        uses[0]?.id,
        item.invoicePaymentId,
      );
    }
    return main;
  }
}
