/**
 * BDD Suite: issue-302 provider webhook gate with real API and database.
 *
 * Given: API server and database run from apps/api/.env with the same ALLOWED_BILLING_SERVICE_PROVIDERS as this process, and a zero-amount invoice is linked to a payment intent.
 * When: the provider webhook is posted with the operator secret, as the API's own webhook calls are, first for a provider outside the list and then for a listed one.
 * Then: the unlisted provider is refused with 400 and both rows stay unpaid; the listed provider settles the invoice and the payment intent.
 */

import { attachPaymentCurrency } from "../../../test-utils/payment-currency";
import { getPostgresClient } from "@sps/shared-backend-database-config";
import { ALLOWED_BILLING_SERVICE_PROVIDERS } from "@sps/shared-utils";
import { api as billingModuleInvoiceApi } from "@sps/billing/models/invoice/sdk/server";
import { api as billingModulePaymentIntentApi } from "@sps/billing/models/payment-intent/sdk/server";
import { api as billingModulePaymentIntentsToInvoicesApi } from "@sps/billing/relations/payment-intents-to-invoices/sdk/server";
import { getApiUrl, getRequiredEnv } from "../../issue-154/test-utils/env";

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

    const payment = { invoiceId: invoice.id, paymentIntentId: paymentIntent.id };
    cleanupTasks.unshift(
      await attachPaymentCurrency({
        ...payment,
        host: getApiUrl(),
        headers: secretHeaders(),
        provider,
      }),
    );
    return payment;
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

  afterAll(async () => { await getPostgresClient().end(); });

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

  const enabled = ALLOWED_BILLING_SERVICE_PROVIDERS.split(",").includes("dummy");
  it.each([
    { provider: "dummy", amount: 100, authenticated: false, status: 403 },
    { provider: "dummy", amount: 100, authenticated: true, status: 200 },
    { provider: "dummy", amount: 0, authenticated: true, status: 200 },
    { provider: "stripe", amount: 100, authenticated: true, status: 403 },
  ])(
    `Dummy ${enabled ? "enabled" : "disabled"} for $provider invoice of $amount with operator credentials $authenticated`,
    async ({ provider, amount, authenticated, status }) => {
      const payment = await createPayment(amount, provider);
      const initial = { invoice: "open", paymentIntent: "requires_payment_method" };
      await expect(readStatuses(payment)).resolves.toEqual(initial);
      const response = await postWebhook({
        provider: "dummy",
        invoiceId: payment.invoiceId,
        authenticated,
      });
      const expectedStatus = enabled ? status : 400;
      expect(response.status).toBe(expectedStatus);
      await expect(readStatuses(payment)).resolves.toEqual(
        expectedStatus === 200 ? { invoice: "paid", paymentIntent: "succeeded" } : initial,
      );
    },
  );
});
