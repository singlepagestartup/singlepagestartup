import type { IModel as IInvoice } from "@sps/billing/models/invoice/sdk/model";
import { parseExactMonetaryAmount } from "@sps/backend-utils";
import type { Service as Payments } from "../index";

export class ProviderCheckoutRejected extends Error {
  readonly status = 503;

  static checkResponse(provider: string, { status }: Response) {
    if ([401, 403, 429].includes(status)) {
      throw new ProviderCheckoutRejected(
        `${provider} rejected invoice creation (HTTP ${status})`,
      );
    }
  }
}

type InvoiceTerms = Pick<IInvoice, "provider" | "amount" | "status"> &
  Partial<Pick<IInvoice, "successUrl" | "cancelUrl">>;
type ProviderResult = Partial<Pick<IInvoice, "providerId" | "paymentUrl">>;

interface ICheckoutIntent {
  id: string;
  checkoutDispatchStartedAt?: Date | null;
}

export class ProviderCheckout {
  constructor(private readonly payments: Payments) {}

  async prepare<T>(
    intent: ICheckoutIntent,
    operation: () => Promise<T>,
  ): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (intent.checkoutDispatchStartedAt) {
        const released = await this.payments.repository.withPaymentIntentLock(
          intent.id,
          async () => {
            const current = await this.payments.findById({ id: intent.id });
            if (
              current?.checkoutDispatchStartedAt?.getTime() !==
              intent.checkoutDispatchStartedAt?.getTime()
            ) {
              return;
            }
            const links =
              await this.payments.module.paymentIntentsToInvoices.find({
                params: {
                  filters: {
                    and: [
                      {
                        column: "paymentIntentId",
                        method: "eq",
                        value: intent.id,
                      },
                    ],
                  },
                },
              });
            if (!links.length) {
              return this.payments.releaseCheckoutDispatchClaim(intent.id);
            }
          },
        );
        if (released && error instanceof Error) {
          throw new ProviderCheckoutRejected(error.message, { cause: error });
        }
      }
      throw error;
    }
  }

  async open(intent: ICheckoutIntent, terms: InvoiceTerms) {
    const prepareInvoice = () =>
      this.payments.repository.withPaymentIntentLock(intent.id, async () => {
        const current = await this.payments.findById({ id: intent.id });
        if (!current || ["failed", "canceled"].includes(current.status)) {
          throw new Error("Conflict error. The payment attempt is closed");
        }
        if (
          parseExactMonetaryAmount(current.amount) !==
          parseExactMonetaryAmount(terms.amount)
        ) {
          throw new Error("Conflict error. Payment attempt amount changed");
        }
        const { invoice, paymentIntentsToInvoices } = this.payments.module;
        const links = await paymentIntentsToInvoices.find({
          params: {
            filters: {
              and: [
                { column: "paymentIntentId", method: "eq", value: intent.id },
              ],
            },
          },
        });
        if (links.length) {
          const previous = await invoice.findById({ id: links[0].invoiceId });
          if (
            links.length === 1 &&
            previous?.provider === terms.provider &&
            (previous.status === "paid" ||
              (["open", "draft"].includes(previous.status) &&
                (previous.paymentUrl ||
                  current.checkoutDispatchState === "exposed")))
          ) {
            return { invoice: previous, send: false };
          }
          throw new Error(
            "Conflict error. Payment dispatch is already in progress or its outcome is unknown",
          );
        }
        if (["succeeded", "requires_reconciliation"].includes(current.status)) {
          throw new Error("Conflict error. The payment attempt is closed");
        }
        const issued = current.checkoutMetadata?.issuedInvoiceId;
        const saved =
          typeof issued === "string"
            ? await invoice.bindServiceInvoice(issued, terms)
            : await invoice.create({ data: terms });
        await paymentIntentsToInvoices.create({
          data: { paymentIntentId: current.id, invoiceId: saved.id },
        });
        return { invoice: saved, send: true };
      });
    return this.prepare(intent, prepareInvoice);
  }

  async reject(intentId: string, invoiceId: string, provider: string) {
    return this.payments.repository.withPaymentIntentLock(
      intentId,
      async () => {
        const { invoice, paymentIntentsToInvoices } = this.payments.module;
        await invoice.lockForSettlement(invoiceId);
        const current = await invoice.findById({ id: invoiceId });
        const intent = await this.payments.findById({ id: intentId });
        if (!current || !intent) return;
        const links = await paymentIntentsToInvoices.find({
          params: {
            filters: {
              and: [{ column: "invoiceId", method: "eq", value: invoiceId }],
            },
          },
        });
        if (
          links.length !== 1 ||
          links[0].paymentIntentId !== intentId ||
          current.provider !== provider
        )
          return;
        if (current.status === "paid") return current;
        if (
          intent.status === "succeeded" ||
          current.providerId ||
          current.paymentUrl ||
          !["open", "draft"].includes(current.status)
        )
          return;
        const canRetry =
          intent.checkoutDispatchState === "dispatching" &&
          intent.status === "requires_payment_method";
        if (current.variant === "service-result") {
          const reopened = await invoice.reopenServiceInvoice(
            invoiceId,
            provider,
            current.status,
          );
          if (!reopened)
            throw new Error(
              "Conflict error. The issued service invoice changed",
            );
          await paymentIntentsToInvoices.repository.purgeForMaintenance(
            links[0].id,
          );
        } else if (canRetry) {
          await paymentIntentsToInvoices.repository.purgeForMaintenance(
            links[0].id,
          );
          await invoice.repository.purgeForMaintenance(current.id);
        } else {
          await invoice.update({ id: current.id, data: { status: "failed" } });
        }
        if (canRetry) {
          await this.payments.releaseCheckoutDispatchClaim(intent.id);
        } else {
          await this.payments.failUnpaidIntent(intent.id, intent.status, true);
        }
        return;
      },
    );
  }

  async run(
    intent: ICheckoutIntent,
    terms: InvoiceTerms & { provider: string },
    send: (invoice: IInvoice) => Promise<ProviderResult>,
  ) {
    const attempt = await this.open(intent, terms);
    if (!attempt.send) return attempt.invoice;
    let result: ProviderResult;
    try {
      result = await send(attempt.invoice);
    } catch (error) {
      if (error instanceof ProviderCheckoutRejected) {
        const settled = await this.reject(
          intent.id,
          attempt.invoice.id,
          terms.provider,
        );
        if (settled) return settled;
      }
      throw error;
    }
    return this.payments.repository.withPaymentIntentLock(
      intent.id,
      async () => {
        const invoices = this.payments.module.invoice;
        await invoices.lockForSettlement(attempt.invoice.id);
        const current = await invoices.findById({ id: attempt.invoice.id });
        if (!current || current.provider !== terms.provider)
          throw new Error("Conflict error. Invoice provider changed");
        if (current.status === "paid" || !Object.keys(result).length)
          return current;
        if (current.status !== "open")
          throw new Error("Conflict error. Invoice is no longer open");
        const updated = await invoices.update({ id: current.id, data: result });
        if (!updated) throw new Error("Not Found error. Invoice not found");
        return updated;
      },
    );
  }
}
