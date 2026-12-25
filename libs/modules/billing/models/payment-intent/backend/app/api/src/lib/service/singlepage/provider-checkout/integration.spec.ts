import { createHmac, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { Table as InvoiceLink } from "@sps/billing/relations/payment-intents-to-invoices/backend/repository/database";
import {
  consistencyContext,
  createAppAssembly,
  configureRecordAccess,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";
import Stripe from "stripe";
import { createServices } from "@sps/billing/backend/app/api/src/lib/services";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  CLOUDPAYMENTS_PUBLIC_ID: "offline",
  CLOUDPAYMENTS_API_SECRET: "offline",
  TIPTOPPAY_PUBLIC_ID: "offline",
  TIPTOPPAY_API_SECRET: "offline",
  RBAC_SECRET_KEY: "offline",
  STRIPE_SECRET_KEY: "sk_test_offline",
  PAYKEEPER_BASE_URL: "https://paykeeper.fixture.invalid",
  PAYKEEPER_API_LOGIN: "offline",
  PAYKEEPER_API_PASSWORD: "offline",
  PAYKEEPER_WEBHOOK_SECRET: "offline",
}));

const mockStripeSession = jest.fn();
const mockStripeProducts = jest
  .fn()
  .mockResolvedValue({ data: [{ id: "product" }] });
jest.mock("stripe", () => ({
  __esModule: true,
  default: Object.assign(
    jest.fn().mockImplementation(() => ({
      products: { search: () => mockStripeProducts() },
      prices: {
        list: async () => ({ data: [{ id: "price", unit_amount: 1234 }] }),
      },
      checkout: {
        sessions: {
          create: (...args: unknown[]) => mockStripeSession(...args),
        },
      },
    })),
    { errors: jest.requireActual("stripe").errors },
  ),
}));

function fixtureServices() {
  const assembly = createAppAssembly();
  configureRecordAccess(
    {
      create: jest.fn(),
      remove: jest.fn(),
      visibility: async () => () => undefined,
    },
    assembly,
  );
  return createServices(assembly);
}

afterAll(async () => {
  await getPostgresClient().end();
});

it("retries PayKeeper token failure on the same payment intent before creating an invoice", async () => {
  const network = jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("Unexpected request"));
  const rollback = new Error("Roll back PayKeeper checkout fixture");
  try {
    await expect(
      withConsistencyTransaction(getDrizzle({}), async () => {
        const service = fixtureServices().paymentIntent;
        const [existing] = await service.module.currency.find({
          params: {
            filters: { and: [{ column: "slug", method: "eq", value: "rub" }] },
          },
        });
        const currency =
          existing ??
          (await service.module.currency.create({
            data: {
              slug: "rub",
              title: "RUB",
              symbol: "₽",
              minorUnitDigits: 2,
            },
          }));
        const { id } = await service.create({
          data: { amount: 12.34, type: "subscription" },
        });
        const metadata = { paymentIntentId: id };
        await service.prepareCheckoutDispatch({
          id,
          provider: "paykeeper",
          currencyId: currency.id,
          metadata,
        });
        const checkout = async () => {
          const entity = await service.claimCheckoutDispatch({
            id,
            provider: "paykeeper",
            normalizeSubscription: true,
          });
          if (!entity) {
            throw new Error("Expected PayKeeper checkout claim");
          }
          return service.paykeeper({
            entity,
            action: "create",
            currency: currency.slug,
            email: "fixture@example.invalid",
            metadata,
          });
        };
        network.mockResolvedValueOnce(
          new Response("Rate limited", { status: 429 }),
        );
        await expect(checkout()).rejects.toThrow(
          "Failed to get security token",
        );
        expect(network).toHaveBeenCalledTimes(1);
        expect(await service.findById({ id })).toMatchObject({
          checkoutDispatchState: "prepared",
          checkoutDispatchStartedAt: null,
          type: "one_off",
        });
        const tx = consistencyContext.getStore()!.database!;
        const invoiceLinks = () =>
          tx
            .select()
            .from(InvoiceLink)
            .where(eq(InvoiceLink.paymentIntentId, id));
        let rejectedId: string | undefined;
        network
          .mockResolvedValueOnce(Response.json({ token: "fixture" }))
          .mockImplementationOnce(async () => {
            const [link] = await invoiceLinks();
            rejectedId = link.invoiceId;
            return new Response("", { status: 401 });
          });
        await expect(checkout()).rejects.toThrow("HTTP 401");
        expect(await invoiceLinks()).toEqual([]);
        expect(rejectedId).toBeDefined();
        expect(
          await tx.select().from(Invoice).where(eq(Invoice.id, rejectedId!)),
        ).toEqual([]);
        network
          .mockResolvedValueOnce(Response.json({ token: "fixture" }))
          .mockResolvedValueOnce(
            Response.json({
              invoice_id: "fixture",
              invoice_url: "https://paykeeper.fixture.invalid/pay",
            }),
          );
        const exposed = await checkout();
        expect(exposed).toMatchObject({
          providerId: "fixture",
          paymentUrl: "https://paykeeper.fixture.invalid/pay",
        });
        // A late rejection must leave the provider's payable invoice connected.
        await expect(
          service.module.paymentIntentsToInvoices.releaseUnpaidCheckout(
            id,
            exposed.id,
            "paykeeper",
          ),
        ).rejects.toThrow("not a rejected checkout");
        expect(await invoiceLinks()).toMatchObject([
          { invoiceId: exposed.id, deletedAt: null },
        ]);
        expect(
          await service.module.invoice.findById({ id: exposed.id }),
        ).toMatchObject({
          providerId: "fixture",
        });
        expect(
          network.mock.calls.map(([url]) => new URL(String(url)).pathname),
        ).toEqual([
          "/info/settings/token/",
          "/info/settings/token/",
          "/change/invoice/preview/",
          "/info/settings/token/",
          "/change/invoice/preview/",
        ]);
        throw rollback;
      }),
    ).rejects.toBe(rollback);
  } finally {
    network.mockRestore();
  }
});

it.each(["cloudpayments", "tiptoppay"] as const)(
  "%s releases an issued invoice after rejection and preserves an uncertain attempt for settlement",
  async (provider) => {
    const network = jest
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Unexpected request"));
    const rollback = new Error("Roll back checkout fixture");
    try {
      await expect(
        withConsistencyTransaction(getDrizzle({}), async () => {
          const billing = fixtureServices();
          const service = billing.paymentIntent;
          const slug = provider === "cloudpayments" ? "rub" : "kzt";
          const [existing] = await service.module.currency.find({
            params: {
              filters: { and: [{ column: "slug", method: "eq", value: slug }] },
            },
          });
          const currency =
            existing ??
            (await service.module.currency.create({
              data: {
                slug,
                title: slug.toUpperCase(),
                symbol: slug,
                minorUnitDigits: 2,
              },
            }));
          const webhook = (
            invoiceId: string,
            paymentIntentId: string,
            transactionId: string,
          ) => {
            const data = {
              TransactionId: transactionId,
              Amount: 12.34,
              Currency: slug.toUpperCase(),
              Status: "Completed",
              OperationType: "Payment",
              Data: JSON.stringify({ invoiceId, paymentIntentId }),
            };
            const rawBody = JSON.stringify(data);
            const signature = createHmac("sha256", "offline")
              .update(rawBody)
              .digest("base64");
            return service[provider]({
              action: "webhook",
              data,
              rawBody,
              headers: {
                "content-hmac": signature,
                "x-content-hmac": signature,
              },
            } as Parameters<typeof service.cloudpayments>[0] &
              Parameters<typeof service.tiptoppay>[0]);
          };
          const prepare = async (invoiceId: string) => {
            const intent = await service.create({ data: { amount: 12.34 } });
            await service.prepareCheckoutDispatch({
              id: intent.id,
              provider,
              currencyId: currency.id,
              metadata: { issuedInvoiceId: invoiceId },
            });
            const claimed = await service.claimCheckoutDispatch({
              id: intent.id,
              provider,
            });
            if (!claimed) throw new Error("Expected a claimed payment attempt");
            return {
              action: "create" as const,
              entity: claimed,
              currency: currency.slug,
              email: "fixture@example.invalid",
              metadata: { paymentIntentId: intent.id },
            };
          };
          const rejectedInvoice =
            await service.module.invoice.issueServiceInvoice("12.34");
          const first = await prepare(rejectedInvoice.id);
          network.mockResolvedValueOnce(
            Response.json({ Success: false, Model: null }, { status: 400 }),
          );
          await expect(service[provider](first)).rejects.toThrow(
            "rejected invoice creation",
          );
          expect(
            await service.module.invoice.findById({ id: rejectedInvoice.id }),
          ).toMatchObject({ status: "draft", provider: null });
          expect(await service.findById({ id: first.entity.id })).toMatchObject(
            {
              status: "requires_payment_method",
              checkoutDispatchState: "prepared",
            },
          );
          for (const status of [401, 429]) {
            const entity = await service.claimCheckoutDispatch({
              id: first.entity.id,
              provider,
            });
            if (!entity) {
              throw new Error(
                "Expected the same Payment Intent to be retryable",
              );
            }
            network.mockResolvedValueOnce(new Response("Rejected", { status }));
            await expect(
              service[provider]({ ...first, entity }),
            ).rejects.toThrow(`HTTP ${status}`);
            expect(await service.findById({ id: entity.id })).toMatchObject({
              checkoutDispatchState: "prepared",
            });
          }
          const wallet = await service.prepareWalletPayment({
            amount: "12.34",
            currencyId: currency.id,
            invoiceId: rejectedInvoice.id,
          });
          const sender = await billing.wallet.create({ data: {} });
          const recipient = await billing.wallet.create({ data: {} });
          await billing.wallet.updateCurrencyPolicy(sender.id, "single", [
            currency.id,
          ]);
          await billing.wallet.updateCurrencyPolicy(recipient.id, "single", [
            currency.id,
          ]);
          await billing.walletsToCurrencies.applyDelta(
            sender.id,
            currency.id,
            "12.34",
          );
          const receipt = await billing.transaction.postWalletOperation(
            {
              senderWalletId: sender.id,
              recipientWalletId: recipient.id,
              currencyId: currency.id,
              amount: "12.34",
              operationType: "checkout",
              operationKey: randomUUID(),
              purpose: "checkout",
              movements: [
                {
                  fromWalletId: sender.id,
                  toWalletId: recipient.id,
                  currencyId: currency.id,
                  amount: "12.34",
                },
              ],
              charges: [],
            },
            {
              paymentIntentId: wallet.id,
              invoiceId: rejectedInvoice.id,
              amount: "12.34",
            },
          );
          expect(
            await service.module.invoice.findById({ id: rejectedInvoice.id }),
          ).toMatchObject({
            status: "paid",
            provider: "wallet",
            providerId: receipt.id,
          });
          const invoice =
            await service.module.invoice.issueServiceInvoice("12.34");
          const retry = await prepare(invoice.id);
          network.mockRejectedValueOnce(new Error("fixture timeout"));
          await expect(service[provider](retry)).rejects.toThrow(
            "fixture timeout",
          );
          await service.failUnpaidIntent(retry.entity.id, retry.entity.status);
          const pending = await service.findById({ id: retry.entity.id });
          expect(pending).toMatchObject({
            status: "requires_payment_method",
            checkoutDispatchState: "dispatching",
          });
          await expect(service[provider](retry)).rejects.toThrow(
            "outcome is unknown",
          );
          if (provider === "cloudpayments") {
            const [_url, request] = network.mock.calls[3];
            expect(new Headers(request?.headers).get("X-Request-ID")).toBe(
              retry.entity.id,
            );
            expect(
              new Headers(network.mock.calls[0][1]?.headers).get(
                "X-Request-ID",
              ),
            ).toBe(first.entity.id);
            expect(JSON.parse(String(request?.body))).toMatchObject({
              Email: retry.email,
              Amount: 12.34,
              Currency: "RUB",
              JsonData: {
                invoiceId: invoice.id,
                paymentIntentId: retry.entity.id,
              },
            });
          }
          await expect(
            service.prepareWalletPayment({
              amount: "12.34",
              currencyId: currency.id,
              invoiceId: invoice.id,
            }),
          ).rejects.toThrow("no longer available");
          expect(network).toHaveBeenCalledTimes(4);
          const links = await service.module.paymentIntentsToInvoices.find({
            params: {
              filters: {
                and: [{ column: "invoiceId", method: "eq", value: invoice.id }],
              },
            },
          });
          expect(links.map((row) => row.paymentIntentId)).toEqual([
            retry.entity.id,
          ]);
          const paymentId = randomUUID();
          await expect(
            webhook(invoice.id, first.entity.id, paymentId),
          ).rejects.toThrow("association");
          await expect(
            webhook(invoice.id, retry.entity.id, paymentId),
          ).resolves.toEqual({ code: 0 });
          await expect(
            webhook(invoice.id, retry.entity.id, paymentId),
          ).resolves.toEqual({ code: 0 });
          expect(await service[provider](retry)).toMatchObject({
            id: invoice.id,
            status: "paid",
          });
          expect(
            await service.module.invoicesToTransactions.find({
              params: {
                filters: {
                  and: [
                    { column: "invoiceId", method: "eq", value: invoice.id },
                  ],
                },
              },
            }),
          ).toHaveLength(1);
          expect(network).toHaveBeenCalledTimes(4);

          const racingInvoice =
            await service.module.invoice.issueServiceInvoice("12.34");
          const race = await prepare(racingInvoice.id);
          network.mockImplementationOnce(async () => {
            await webhook(racingInvoice.id, race.entity.id, randomUUID());
            return Response.json({ Success: false, Model: null });
          });
          expect(await service[provider](race)).toMatchObject({
            id: racingInvoice.id,
            status: "paid",
          });
          expect(await service[provider](race)).toMatchObject({
            id: racingInvoice.id,
            status: "paid",
          });
          expect(network).toHaveBeenCalledTimes(5);

          const exposedInvoice =
            await service.module.invoice.issueServiceInvoice("12.34");
          const exposed = await prepare(exposedInvoice.id);
          network.mockResolvedValueOnce(
            Response.json({
              Success: true,
              Model: { InternalId: 123, Url: "https://fixture.invalid/pay" },
            }),
          );
          expect(await service[provider](exposed)).toMatchObject({
            id: exposedInvoice.id,
            paymentUrl: "https://fixture.invalid/pay",
          });
          expect(await service[provider](exposed)).toMatchObject({
            id: exposedInvoice.id,
            providerId: "123",
          });
          expect(network).toHaveBeenCalledTimes(6);
          throw rollback;
        }),
      ).rejects.toBe(rollback);
    } finally {
      network.mockRestore();
    }
  },
);

it("reconciles an issued Stripe checkout from authenticated Session metadata after a lost response", async () => {
  const rollback = new Error("Roll back Stripe checkout fixture");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const billing = fixtureServices();
      const service = billing.paymentIntent;
      const [existing] = await billing.currency.find({
        params: {
          filters: { and: [{ column: "slug", method: "eq", value: "usd" }] },
        },
      });
      const currency =
        existing ??
        (await billing.currency.create({
          data: {
            slug: "usd",
            title: "USD",
            symbol: "USD",
            minorUnitDigits: 2,
          },
        }));
      const invoice = await billing.invoice.issueServiceInvoice("12.34");
      const prepare = async () => {
        const intent = await service.create({
          data: { amount: 12.34, type: "one_off" },
        });
        await service.prepareCheckoutDispatch({
          id: intent.id,
          provider: "stripe",
          currencyId: currency.id,
          metadata: { issuedInvoiceId: invoice.id },
        });
        const claimed = await service.claimCheckoutDispatch({
          id: intent.id,
          provider: "stripe",
        });
        if (!claimed) throw new Error("Expected Stripe claim");
        return {
          entity: claimed,
          action: "create" as const,
          email: "fixture@example.invalid",
          currency: "usd",
          metadata: {
            email: "fixture@example.invalid",
            paymentIntentId: claimed.id,
          },
        };
      };
      const declined = await prepare();
      mockStripeSession.mockRejectedValueOnce(
        new Stripe.errors.StripeInvalidRequestError({
          message: "Invalid session",
          statusCode: 400,
        }),
      );
      await expect(service.stripe(declined)).rejects.toThrow("Invalid session");
      expect(await billing.invoice.findById({ id: invoice.id })).toMatchObject({
        status: "draft",
        provider: null,
      });
      const preflight = await service.claimCheckoutDispatch({
        id: declined.entity.id,
        provider: "stripe",
      });
      if (!preflight) {
        throw new Error("Expected a second Stripe claim");
      }
      mockStripeProducts.mockRejectedValueOnce(
        new Error("catalog unavailable"),
      );
      await expect(
        service.stripe({ ...declined, entity: preflight }),
      ).rejects.toThrow("catalog unavailable");
      expect(await service.findById({ id: declined.entity.id })).toMatchObject({
        checkoutDispatchState: "prepared",
      });
      expect(mockStripeSession).toHaveBeenCalledTimes(1);

      const rateLimited = await service.claimCheckoutDispatch({
        id: declined.entity.id,
        provider: "stripe",
      });
      if (!rateLimited) {
        throw new Error("Expected a Stripe claim after the catalog recovered");
      }
      mockStripeSession.mockRejectedValueOnce(
        new Stripe.errors.StripeRateLimitError({
          message: "rate limited",
          statusCode: 429,
        }),
      );
      await expect(
        service.stripe({ ...declined, entity: rateLimited }),
      ).rejects.toThrow("rate limited");
      expect(await service.findById({ id: declined.entity.id })).toMatchObject({
        checkoutDispatchState: "prepared",
      });

      const retry = await prepare();
      mockStripeSession.mockRejectedValueOnce(new Error("Stripe timeout"));
      await expect(service.stripe(retry)).rejects.toThrow("Stripe timeout");
      await expect(service.stripe(retry)).rejects.toThrow("outcome is unknown");
      const sessionId = "cs_" + randomUUID();
      const paymentId = "pi_" + randomUUID();
      const event = (intentId: string) => ({
        action: "webhook" as const,
        data: {
          type: "checkout.session.completed",
          data: {
            object: {
              object: "checkout.session",
              id: sessionId,
              status: "complete",
              payment_status: "paid",
              mode: "payment",
              currency: "usd",
              amount_total: 1234,
              metadata: { paymentIntentId: intentId },
              payment_intent: {
                id: paymentId,
                status: "succeeded",
                currency: "usd",
                amount_received: 1234,
                latest_charge: {
                  id: "ch_" + paymentId,
                  status: "succeeded",
                  currency: "usd",
                  payment_intent: paymentId,
                  amount_captured: 1234,
                },
              },
            },
          },
        } as unknown as Stripe.Response<Stripe.Event>,
      });
      await expect(service.stripe(event(declined.entity.id))).rejects.toThrow(
        "Pending Stripe invoice not found",
      );
      await expect(
        service.stripe(event(retry.entity.id)),
      ).resolves.toMatchObject({
        id: invoice.id,
        status: "paid",
        providerId: sessionId,
      });
      await expect(
        service.stripe(event(retry.entity.id)),
      ).resolves.toMatchObject({ id: invoice.id, status: "paid" });
      expect(
        await billing.invoicesToTransactions.find({
          params: {
            filters: {
              and: [{ column: "invoiceId", method: "eq", value: invoice.id }],
            },
          },
        }),
      ).toHaveLength(1);
      expect(mockStripeSession).toHaveBeenCalledTimes(3);
      expect(mockStripeSession.mock.calls[2][1]).toEqual({
        idempotencyKey: `sps:${retry.entity.id}:checkout`,
        maxNetworkRetries: 0,
      });
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});
