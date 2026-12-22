import type { IModel as IInvoice } from "@sps/billing/models/invoice/sdk/model";
import type { Table } from "@sps/billing/models/payment-intent/backend/repository/database";
import type { Repository } from "../../../repository";
import type { Service as PaymentIntentService } from "../index";
import type { IProviderApplication } from "@sps/billing/models/transaction/backend/app/api/src/lib/service/singlepage/provider-payments";
import Decimal from "decimal.js";

type IPaymentIntent = typeof Table.$inferSelect;

const Money = Decimal.clone({ precision: 96 });

export interface IExecuteProps {
  invoiceId: string;
  provider: string;
  amount: number | string;
  providerId?: string | null;
  paymentIntentId?: string;
  settledProviderId?: string;
  confirmedCurrency?: string;
  providerPayments?: IProviderApplication[];
  confirmation?: {
    paymentId: string;
    chargeId?: string;
    balanceTransactionId?: string;
    currency: string;
  };
  validate?: (props: {
    invoice: IInvoice;
    paymentIntents: IPaymentIntent[];
  }) => void;
}

export interface IProviderPeriodReceipt {
  provider: string;
  contractPaymentIntentId: string;
  providerSubscriptionId: string;
  providerInvoiceId: string;
  periodStart: string;
  periodEnd: string;
  amount: number;
  currency: string;
  initial: boolean;
  recordedPaymentIntentId?: string;
}

export type IExpireProps = { invoiceId: string } & (
  | { provider: string | null; expiresBefore: Date; providerId?: never }
  | { provider: "stripe"; providerId: string; expiresBefore?: never }
);

interface IConstructorProps {
  repository: Pick<Repository, "withPaymentIntentLocks" | "walletAmount">;
  service: Pick<PaymentIntentService, "findById" | "update" | "module">;
}

export class Service {
  constructor(private readonly dependencies: IConstructorProps) {}

  async withInvoice<T>(
    props: {
      invoiceId: string;
      provider: string | null;
      paymentIntentId?: string;
    },
    operation: (invoice: IInvoice, intents: IPaymentIntent[]) => Promise<T>,
  ): Promise<T> {
    const { repository, service } = this.dependencies;
    const readLinks = () =>
      service.module.paymentIntentsToInvoices.find({
        params: {
          filters: {
            and: [
              { column: "invoiceId", method: "eq", value: props.invoiceId },
            ],
          },
        },
      });
    const links = await readLinks();
    const ids = [
      ...new Set((links || []).map((link) => link.paymentIntentId)),
    ].sort();
    if (
      !ids.length ||
      (props.paymentIntentId &&
        (ids.length !== 1 || ids[0] !== props.paymentIntentId))
    ) {
      throw new Error(
        "Conflict error. Invoice payment intent association is missing or ambiguous",
      );
    }
    return repository.withPaymentIntentLocks(ids, async () => {
      await service.module.invoice.lockForSettlement(props.invoiceId);
      const currentLinks = await readLinks();
      const currentIds = [
        ...new Set((currentLinks || []).map((link) => link.paymentIntentId)),
      ].sort();
      if (JSON.stringify(currentIds) !== JSON.stringify(ids)) {
        throw new Error(
          "Conflict error. Invoice payment intent association changed",
        );
      }
      const invoice = await service.module.invoice.findById({
        id: props.invoiceId,
      });
      if (!invoice) {
        throw new Error("Not Found error. Invoice not found");
      }
      if (invoice.provider !== props.provider) {
        throw new Error(
          "Permission error. Invoice belongs to another payment provider",
        );
      }
      const intents: IPaymentIntent[] = [];
      for (const id of ids) {
        const intent = await service.findById({ id });
        if (!intent) {
          throw new Error("Not Found error. Payment intent not found");
        }
        intents.push(intent);
      }
      return operation(invoice, intents);
    });
  }

  execute(props: IExecuteProps): Promise<IInvoice> {
    return this.withInvoice(props, async (invoice, intents) => {
      await this.validate(props, invoice, intents);
      if (this.isCanceled(invoice, intents)) {
        throw new Error("Conflict error. Payment was canceled");
      }
      return this.record(props, invoice, intents);
    });
  }

  isCanceled(invoice: IInvoice, intents: IPaymentIntent[]) {
    return (
      invoice.status === "canceled" ||
      intents.some((intent) => intent.status === "canceled")
    );
  }

  async validate(
    props: IExecuteProps,
    invoice: IInvoice,
    intents: IPaymentIntent[],
  ) {
    if (
      props.providerId !== undefined &&
      invoice.providerId !== props.providerId
    ) {
      throw new Error("Conflict error. Invoice provider ID changed");
    }
    const confirmedAmount = new Money(props.amount);
    if (!confirmedAmount.isFinite() || confirmedAmount.isNegative()) {
      throw new Error("Validation error. Invalid confirmed amount");
    }
    const { service, repository } = this.dependencies;
    const invoiceAmount = await service.module.invoice.walletAmount(invoice.id);
    if (!invoiceAmount || !confirmedAmount.eq(invoiceAmount)) {
      throw new Error(
        "Validation error. Payment amount does not match the invoice",
      );
    }
    let remaining = confirmedAmount;
    const shares = await Promise.all(
      intents.map((intent) => repository.walletAmount(intent.id)),
    );
    for (const share of shares) {
      if (!share) {
        throw new Error("Conflict error. Invoice payment intent is missing");
      }
      const intentAmount = new Money(share);
      if (intentAmount.gt(remaining)) {
        throw new Error(
          "Validation error. Payment amount does not cover the payment intents",
        );
      }
      // Already succeeded intents still consume their share on delivery retries.
      remaining = remaining.minus(intentAmount);
    }
    if (!remaining.isZero()) {
      throw new Error(
        "Validation error. Invoice amount differs from its payment intent shares",
      );
    }
    if (
      props.settledProviderId &&
      invoice.providerId &&
      invoice.providerId !== props.settledProviderId
    ) {
      throw new Error(
        "Conflict error. Invoice is already associated with another payment",
      );
    }
    props.validate?.({ invoice, paymentIntents: intents });
  }

  private async paymentCurrency(
    props: IExecuteProps,
    intents: IPaymentIntent[],
  ) {
    const { service } = this.dependencies;
    const links = await service.module.paymentIntentsToCurrencies.find({
      params: {
        filters: {
          and: [
            {
              column: "paymentIntentId",
              method: "inArray",
              value: intents.map((intent) => intent.id),
            },
          ],
        },
      },
    });
    const currencies = new Set<string>();
    for (const intent of intents) {
      const expected = new Set(
        links
          .filter((link) => link.paymentIntentId === intent.id)
          .map((link) => link.currencyId),
      );
      if (intent.checkoutCurrencyId) {
        expected.add(intent.checkoutCurrencyId);
      }
      if (expected.size !== 1) {
        throw new Error(
          "Conflict error. Payment intent currency is missing or ambiguous",
        );
      }
      const [currencyId] = expected;
      currencies.add(currencyId);
    }
    const [currencyId] = currencies;
    if (currencies.size !== 1) {
      throw new Error("Conflict error. Invoice covers different currencies");
    }
    const codes = [
      props.confirmedCurrency,
      props.confirmation?.currency,
      ...(props.providerPayments ?? []).map((part) => part.currency),
    ].filter((code): code is string => code !== undefined);
    if (codes.length) {
      const currency = await service.module.currency.findById({
        id: currencyId,
      });
      const slug = currency?.slug.toLowerCase();
      const expected =
        props.provider === "telegram-star" && slug === "telegram-star"
          ? "xtr"
          : slug;
      if (
        codes.some((code) => !code || code.trim().toLowerCase() !== expected)
      ) {
        throw new Error(
          "Conflict error. Confirmed currency differs from the invoice",
        );
      }
    }
    return currencyId;
  }

  async recordPaidInvoice(props: { invoiceId: string; provider: string }) {
    return this.withInvoice(props, async (invoice, intents) => {
      if (
        invoice.status !== "paid" ||
        intents.some((intent) => intent.status !== "succeeded")
      ) {
        throw new Error(
          "Conflict error. An invoice and its payment intents must be confirmed",
        );
      }
      const { service } = this.dependencies;
      const amount = await service.module.invoice.walletAmount(invoice.id);
      if (!amount) {
        throw new Error("Conflict error. Paid invoice is unavailable");
      }
      const terms = { ...props, amount };
      await this.validate(terms, invoice, intents);
      const currencyId = await this.paymentCurrency(terms, intents);
      return service.module.transaction.recordProviderPayment({
        ...terms,
        currencyId,
      });
    });
  }

  async record(
    props: IExecuteProps,
    invoice: IInvoice,
    intents: IPaymentIntent[],
    reconciliation = new Set<string>(),
  ) {
    const { service } = this.dependencies;
    const currencyId = await this.paymentCurrency(props, intents);
    const paid =
      invoice.status === "paid"
        ? invoice
        : await service.module.invoice.update({
            id: invoice.id,
            data: {
              status: "paid",
              ...(props.settledProviderId
                ? { providerId: props.settledProviderId }
                : {}),
            },
          });
    if (!paid) {
      throw new Error("Not Found error. Invoice not found");
    }
    for (const intent of intents) {
      const status = reconciliation.has(intent.id)
        ? "requires_reconciliation"
        : "succeeded";
      if (intent.status !== status) {
        const updated = await service.update({
          id: intent.id,
          data: { status },
        });
        if (!updated) {
          throw new Error("Not Found error. Payment intent not found");
        }
      }
    }
    await service.module.transaction.recordProviderPayment({
      invoiceId: invoice.id,
      currencyId,
      amount: new Money(props.amount).toFixed(),
      provider: props.provider,
      confirmation: props.confirmation,
      providerPayments: props.providerPayments,
    });
    return paid;
  }

  async closeStripePaymentPage(props: {
    invoiceId: string;
    providerId: string;
  }) {
    const { service } = this.dependencies;
    return this.withInvoice(
      { ...props, provider: "stripe" },
      async (invoice) => {
        if (
          invoice.providerId !== props.providerId ||
          invoice.status !== "open" ||
          !invoice.paymentUrl
        ) {
          return invoice;
        }
        const updated = await service.module.invoice.update({
          id: invoice.id,
          data: { ...invoice, paymentUrl: "" },
        });
        if (!updated) {
          throw new Error("Not Found error. Invoice not found");
        }
        return updated;
      },
    );
  }

  async expire(props: IExpireProps): Promise<void> {
    await this.withInvoice(props, (invoice, intents) =>
      this.markExpired(props, invoice, intents),
    );
  }

  async markExpired(
    props: IExpireProps,
    invoice: IInvoice,
    intents: IPaymentIntent[],
  ) {
    const { service } = this.dependencies;
    const failed: string[] = [];
    if (
      (!invoice.providerId &&
        !invoice.paymentUrl &&
        intents.some(
          (intent) =>
            intent.checkoutDispatchState === "dispatching" &&
            !["failed", "canceled"].includes(intent.status),
        )) ||
      (props.provider === "stripe" &&
        (!props.providerId || props.providerId !== invoice.providerId)) ||
      (props.expiresBefore &&
        new Date(invoice.createdAt) >= props.expiresBefore) ||
      ["paid", "canceled"].includes(invoice.status) ||
      intents.some(
        (intent) =>
          intent.status === "succeeded" || intent.status === "canceled",
      )
    ) {
      return failed;
    }
    if (invoice.status !== "failed") {
      const updatedInvoice = await service.module.invoice.update({
        id: invoice.id,
        data: { ...invoice, status: "failed" },
      });
      if (!updatedInvoice) {
        throw new Error("Not Found error. Invoice not found");
      }
    }
    for (const intent of intents) {
      if (intent.status === "failed") {
        continue;
      }
      const links = await service.module.paymentIntentsToInvoices.find({
        params: {
          filters: {
            and: [
              { column: "paymentIntentId", method: "eq", value: intent.id },
            ],
          },
        },
      });
      const invoiceIds = [...new Set(links.map((link) => link.invoiceId))];
      const invoices = await service.module.invoice.find({
        params: {
          filters: {
            and: [{ column: "id", method: "inArray", value: invoiceIds }],
          },
        },
      });
      if (
        !invoiceIds.length ||
        invoices.length !== invoiceIds.length ||
        invoices.some((linkedInvoice) => linkedInvoice.status !== "failed")
      ) {
        continue;
      }
      const updated = await service.update({
        id: intent.id,
        data: { ...intent, status: "failed" },
      });
      if (!updated) {
        throw new Error("Not Found error. Payment intent not found");
      }
      failed.push(intent.id);
    }
    return failed;
  }
}
