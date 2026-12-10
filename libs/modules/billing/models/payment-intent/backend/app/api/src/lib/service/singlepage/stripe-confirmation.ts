import type Stripe from "stripe";
import { currencyPrecision } from "@sps/shared-utils";
import Decimal from "decimal.js";
import type { IExecuteProps } from "./settlement";

type Confirmation = NonNullable<IExecuteProps["confirmation"]>;
type Facts = Pick<
  IExecuteProps,
  "confirmation" | "confirmedCurrency" | "providerPayments"
>;
type Reference<T> = string | T | null | undefined;

export class Service {
  constructor(private readonly stripe: Stripe) {}

  static invoiceAmount(invoice: Stripe.Invoice) {
    // Stripe applies a pre-existing credit balance before calculating amount_due.
    const appliedCredit =
      (invoice.ending_balance ?? invoice.starting_balance) -
      invoice.starting_balance;
    if (
      invoice.starting_balance < 0 &&
      appliedCredit > 0 &&
      appliedCredit <= -invoice.starting_balance &&
      invoice.total === invoice.amount_due + appliedCredit
    )
      return invoice.total;
    return invoice.amount_due;
  }

  private id(reference: Reference<{ id: string }>) {
    return typeof reference === "string" ? reference : reference?.id;
  }

  private async fromCharge(
    reference: string | Stripe.Charge,
    currency: string,
  ) {
    const charge =
      typeof reference === "string"
        ? await this.stripe.charges.retrieve(reference)
        : reference;
    if (
      charge.status !== "succeeded" ||
      charge.currency !== currency ||
      !Number.isSafeInteger(charge.amount_captured) ||
      charge.amount_captured <= 0
    )
      throw new Error(
        "Conflict error. Stripe charge is not captured in the invoice currency",
      );
    return {
      captured: charge.amount_captured,
      confirmation: {
        paymentId: this.id(charge.payment_intent) ?? charge.id,
        chargeId: charge.id,
        balanceTransactionId: this.id(charge.balance_transaction),
        currency,
      },
    };
  }

  private async fromIntent(
    reference: string | Stripe.PaymentIntent,
    currency: string,
  ): Promise<{ captured: number; confirmation: Confirmation }> {
    const intent =
      typeof reference === "string" || !reference.latest_charge
        ? await this.stripe.paymentIntents.retrieve(
            typeof reference === "string" ? reference : reference.id,
            {
              expand: ["latest_charge"],
            },
          )
        : reference;
    if (
      intent.status !== "succeeded" ||
      intent.currency !== currency ||
      !Number.isSafeInteger(intent.amount_received) ||
      intent.amount_received <= 0
    )
      throw new Error(
        "Conflict error. Stripe PaymentIntent has no confirmed amount in the invoice currency",
      );
    if (!intent.latest_charge)
      return {
        captured: intent.amount_received,
        confirmation: { paymentId: intent.id, currency },
      };
    const charge = await this.fromCharge(intent.latest_charge, currency);
    if (
      charge.confirmation.paymentId !== intent.id ||
      charge.captured !== intent.amount_received
    )
      throw new Error(
        "Conflict error. Stripe charge differs from its PaymentIntent",
      );
    return charge;
  }

  private async invoicePayments(invoice: Stripe.Invoice) {
    if (invoice.payments && !invoice.payments.has_more)
      return invoice.payments.data.filter(
        (payment) => payment.status === "paid",
      );
    const rows: Stripe.InvoicePayment[] = [];
    for await (const payment of this.stripe.invoicePayments.list({
      invoice: invoice.id,
      status: "paid",
      limit: 100,
    }))
      rows.push(payment);
    return rows;
  }

  async read(remote: Stripe.Checkout.Session | Stripe.Invoice): Promise<Facts> {
    const session = remote.object === "checkout.session";
    if (
      session
        ? remote.status !== "complete" ||
          !["paid", "no_payment_required"].includes(remote.payment_status)
        : remote.status !== "paid"
    )
      return {};
    const amount = session ? remote.amount_total : remote.amount_paid;
    const currency = remote.currency;
    if (
      !currency ||
      amount == null ||
      !Number.isSafeInteger(amount) ||
      amount < 0
    )
      throw new Error(
        "Validation error. Stripe payment amount or currency is missing",
      );
    if (!session && (remote.amount_remaining > 0 || amount < remote.amount_due))
      throw new Error("Conflict error. Stripe invoice is not fully paid");
    if (amount === 0) return { confirmedCurrency: currency };
    if (session) {
      if (!remote.payment_intent || remote.payment_status !== "paid")
        throw new Error(
          "Validation error. Paid Stripe Checkout Session has no payment intent",
        );
      const payment = await this.fromIntent(remote.payment_intent, currency);
      if (payment.captured !== amount)
        throw new Error(
          "Conflict error. Stripe payment amount differs from Checkout",
        );
      return {
        confirmation: payment.confirmation,
        confirmedCurrency: currency,
      };
    }
    const legacy = remote as Stripe.Invoice & {
      payment_intent?: string | Stripe.PaymentIntent;
      charge?: string | Stripe.Charge;
    };
    const legacyPayment = remote.payments
      ? undefined
      : legacy.payment_intent
        ? await this.fromIntent(legacy.payment_intent, currency)
        : legacy.charge
          ? await this.fromCharge(legacy.charge, currency)
          : undefined;
    if (legacyPayment) {
      if (legacyPayment.captured !== amount)
        throw new Error(
          "Conflict error. Stripe charge amount differs from the invoice",
        );
      if (amount === Service.invoiceAmount(remote))
        return {
          confirmedCurrency: currency,
          confirmation: legacyPayment.confirmation,
        };
    }
    const rows = await this.invoicePayments(remote);
    const providerPayments: NonNullable<Facts["providerPayments"]> = [];
    let confirmation: Confirmation | undefined;
    let applied = 0;
    const ids = new Set<string>();
    for (const row of rows) {
      if (row.amount_paid === 0) continue;
      if (
        !row.id ||
        ids.has(row.id) ||
        this.id(row.invoice) !== remote.id ||
        row.currency !== currency ||
        row.amount_paid == null ||
        !Number.isSafeInteger(row.amount_paid) ||
        row.amount_paid <= 0 ||
        row.status !== "paid"
      )
        throw new Error(
          "Conflict error. Stripe payment allocation differs from its invoice",
        );
      ids.add(row.id);
      applied += row.amount_paid;
      const payment = row.payment.payment_intent
        ? await this.fromIntent(row.payment.payment_intent, currency)
        : row.payment.charge
          ? await this.fromCharge(row.payment.charge, currency)
          : undefined;
      if (payment && payment.captured < row.amount_paid)
        throw new Error(
          "Conflict error. Stripe invoice allocation exceeds its captured payment",
        );
      const ref = payment?.confirmation;
      const paymentId = ref?.paymentId ?? this.id(row.payment.payment_record);
      providerPayments.push({
        invoicePaymentId: row.id,
        amount: new Decimal(row.amount_paid)
          .div(new Decimal(10).pow(currencyPrecision(currency)))
          .toFixed(),
        currency,
        ...(paymentId && { paymentId }),
        ...(ref?.chargeId && { chargeId: ref.chargeId }),
        ...(ref?.balanceTransactionId && {
          balanceTransactionId: ref.balanceTransactionId,
        }),
      });
      if (
        payment &&
        payment.captured === row.amount_paid &&
        row.amount_paid === Service.invoiceAmount(remote)
      )
        confirmation = payment.confirmation;
    }
    if (applied > amount)
      throw new Error(
        "Conflict error. Stripe payment allocations exceed the paid amount",
      );
    return {
      confirmedCurrency: currency,
      ...(providerPayments.length && { providerPayments }),
      ...(providerPayments.length === 1 && confirmation && { confirmation }),
    };
  }
}
