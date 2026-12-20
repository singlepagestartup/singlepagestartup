/**
 * BDD Suite: issue-302 provider webhook gate with real API and database.
 *
 * Given: API server and database run from apps/api/.env with the same ALLOWED_BILLING_SERVICE_PROVIDERS as this process, and a zero-amount invoice is linked to a payment intent.
 * When: the provider webhook is posted with the operator secret, as the API's own webhook calls are, first for a provider outside the list and then for a listed one.
 * Then: the unlisted provider is refused with 400 and both rows stay unpaid; the listed provider settles the invoice and the payment intent.
 */

import { ALLOWED_BILLING_SERVICE_PROVIDERS } from "@sps/shared-utils";
import { api as billingModuleInvoiceApi } from "@sps/billing/models/invoice/sdk/server";
import { api as billingModulePaymentIntentApi } from "@sps/billing/models/payment-intent/sdk/server";
import { api as billingModulePaymentIntentsToInvoicesApi } from "@sps/billing/relations/payment-intents-to-invoices/sdk/server";
import { getApiUrl, getRequiredEnv } from "../issue-154/test-utils/env";

describe("Given: issue-302 provider webhook gate scenario", () => {
  const cleanupTasks: Array<() => Promise<unknown>> = [];

  const secretHeaders = () => {
    return {
      "X-RBAC-SECRET-KEY": getRequiredEnv("RBAC_SECRET_KEY"),
      "Cache-Control": "no-store",
    };
  };

  async function createPayment(amount = 0, provider = "dummy") {
    const invoice = await billingModuleInvoiceApi.create({
      data: {
        amount,
        status: "open",
        provider,
      },
      options: {
        headers: secretHeaders(),
      },
    });
    cleanupTasks.unshift(() => {
      return billingModuleInvoiceApi.delete({
        id: invoice.id,
        options: { headers: secretHeaders() },
      });
    });

    const paymentIntent = await billingModulePaymentIntentApi.create({
      data: {
        amount,
        status: "requires_payment_method",
        type: "one_off",
      },
      options: {
        headers: secretHeaders(),
      },
    });
    cleanupTasks.unshift(() => {
      return billingModulePaymentIntentApi.delete({
        id: paymentIntent.id,
        options: { headers: secretHeaders() },
      });
    });

    const relation = await billingModulePaymentIntentsToInvoicesApi.create({
      data: {
        paymentIntentId: paymentIntent.id,
        invoiceId: invoice.id,
      },
      options: {
        headers: secretHeaders(),
      },
    });
    cleanupTasks.unshift(() => {
      return billingModulePaymentIntentsToInvoicesApi.delete({
        id: relation.id,
        options: { headers: secretHeaders() },
      });
    });

    return { invoiceId: invoice.id, paymentIntentId: paymentIntent.id };
  }

  function postWebhook(props: {
    provider: string;
    invoiceId: string;
    authenticated?: boolean;
  }) {
    return fetch(
      `${getApiUrl()}/api/rbac/subjects/ecommerce-module/orders/payment-intents/${props.provider}/webhook`,
      {
        method: "POST",
        headers: {
          ...(props.authenticated === false ? {} : secretHeaders()),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ data: { id: props.invoiceId } }),
      },
    );
  }

  async function readStatuses(props: {
    invoiceId: string;
    paymentIntentId: string;
  }) {
    const invoice = await billingModuleInvoiceApi.findById({
      id: props.invoiceId,
      options: { headers: secretHeaders() },
    });
    const paymentIntent = await billingModulePaymentIntentApi.findById({
      id: props.paymentIntentId,
      options: { headers: secretHeaders() },
    });

    return {
      invoice: invoice?.status,
      paymentIntent: paymentIntent?.status,
    };
  }

  afterEach(async () => {
    while (cleanupTasks.length) {
      const task = cleanupTasks.shift();

      try {
        await task?.();
      } catch {
        // best effort cleanup
      }
    }
  });

  /**
   * BDD Scenario: webhook for a provider outside the list.
   *
   * Given: a zero-amount invoice linked to a payment intent, and a provider name the list does not contain.
   * When: the webhook for that provider is posted with the invoice id.
   * Then: the API answers 400 and the invoice and payment intent keep their unpaid statuses.
   */
  it("When: the webhook names a provider outside the list Then: it answers 400 and leaves the invoice and payment intent unpaid", async () => {
    const provider = `scenario-unlisted-${Date.now()}`;
    expect(ALLOWED_BILLING_SERVICE_PROVIDERS.split(",")).not.toContain(
      provider,
    );
    const payment = await createPayment();

    const response = await postWebhook({
      provider,
      invoiceId: payment.invoiceId,
    });

    expect(response.status).toBe(400);
    await expect(readStatuses(payment)).resolves.toEqual({
      invoice: "open",
      paymentIntent: "requires_payment_method",
    });
  });

  it.each([false, true])(
    "When: dummy receives a non-zero invoice (operator credential: %s) Then: provider admission and the operator credential control settlement",
    async (authenticated) => {
      const payment = await createPayment(100);
      const allowed =
        ALLOWED_BILLING_SERVICE_PROVIDERS.split(",").includes("dummy");
      const response = await postWebhook({
        provider: "dummy",
        invoiceId: payment.invoiceId,
        authenticated,
      });

      const accepted = allowed && authenticated;
      expect(response.status).toBe(allowed ? (authenticated ? 200 : 403) : 400);
      await expect(readStatuses(payment)).resolves.toEqual({
        invoice: accepted ? "paid" : "open",
        paymentIntent: accepted ? "succeeded" : "requires_payment_method",
      });
    },
  );

  it("settles a free local invoice with a trusted callback when the dummy provider is enabled", async () => {
    const payment = await createPayment();
    const allowed =
      ALLOWED_BILLING_SERVICE_PROVIDERS.split(",").includes("dummy");
    const response = await postWebhook({
      provider: "dummy",
      invoiceId: payment.invoiceId,
      authenticated: true,
    });
    expect(response.status).toBe(allowed ? 200 : 400);
    await expect(readStatuses(payment)).resolves.toEqual({
      invoice: allowed ? "paid" : "open",
      paymentIntent: allowed ? "succeeded" : "requires_payment_method",
    });
  });

  it("keeps an external invoice open when a dummy callback names it", async () => {
    const payment = await createPayment(100, "stripe");
    const response = await postWebhook({
      provider: "dummy",
      invoiceId: payment.invoiceId,
      authenticated: true,
    });
    expect(response.status).toBe(
      ALLOWED_BILLING_SERVICE_PROVIDERS.split(",").includes("dummy")
        ? 403
        : 400,
    );
    await expect(readStatuses(payment)).resolves.toEqual({
      invoice: "open",
      paymentIntent: "requires_payment_method",
    });
  });
});
