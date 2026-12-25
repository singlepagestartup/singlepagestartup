import { purgePrivateFileFixture } from "../../../../../../../../../../../../../tools/testing/purge-fixture";
import type { IOrderWorkScope } from "@sps/ecommerce/models/order/sdk/model";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import {
  configureRecordAccess,
  consistencyContext,
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { createServices as createCommerce } from "@sps/ecommerce/backend/app/api/src/lib/services";
import { Table as OrderPaymentLink } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { Table as PaymentIntent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as InvoiceLink } from "@sps/billing/relations/payment-intents-to-invoices/backend/repository/database";

function commerceFixture() {
  const assembly = createAppAssembly();
  configureRecordAccess(
    {
      create: jest.fn(),
      visibility: async () => () => undefined,
    },
    assembly,
  );
  return createCommerce(assembly);
}

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
});

it.each(["paid", "late-payment", "abandoned"])(
  "keeps the fixed-price order and its payment history for %s work",
  async (scenario) => {
    const lost = scenario === "late-payment";
    const commerce = commerceFixture();
    const rollback = new Error("Roll back the completed test fixture");
    await expect(
      withConsistencyTransaction(getDrizzle({}), async () => {
        const db = consistencyContext.getStore()!.database!;
        await db.execute(sql`set local lock_timeout = '10s'`);
        const store = await commerce.store.create({
          data: { slug: randomUUID() },
        });
        const product = await commerce.product.create({
          data: { slug: randomUUID(), kind: "service", type: "one_off" },
        });
        const offer = await commerce.storesToProducts.create({
          data: {
            storeId: store.id,
            productId: product.id,
            sku: randomUUID(),
            settings: { standalone: true, workPaymentMode: "fixed-result" },
          },
        });
        const [currency] = await db
          .insert(Currency)
          .values({
            slug: randomUUID(),
            symbol: "R",
            title: "Test denomination",
            minorUnitDigits: 2,
          })
          .returning();
        const price = await commerce.attribute.create({
          data: { number: "120", slug: randomUUID() },
        });
        const key = await commerce.attributeKey.create({
          data: { slug: randomUUID(), field: "number", type: "price" },
        });
        await commerce.attributeKeysToAttributes.create({
          data: { attributeId: price.id, attributeKeyId: key.id },
        });
        await commerce.attributesToBillingModuleCurrencies.create({
          data: { attributeId: price.id, billingModuleCurrencyId: currency.id },
        });
        await commerce.storesToProductsToAttributes.create({
          data: { storesToProductsId: offer.id, attributeId: price.id },
        });
        const { order } = commerce;
        const entity = await order.create({ data: {} });
        const line = await commerce.ordersToProducts.createSelection({
          data: {
            orderId: entity.id,
            productId: product.id,
            offerId: offer.id,
          },
        });
        const scope: IOrderWorkScope = {
          orderId: entity.id,
          taskId: randomUUID(),
          customerId: randomUUID(),
          storeId: store.id,
        };
        const input = {
          ...scope,
          offerId: offer.id,
          kind: "individual-service" as const,
        };
        await expect(order.work.register(input)).resolves.toMatchObject({
          workPricing: { mode: "fixed-result", price: "120" },
        });
        await commerce.attribute.update({
          id: price.id,
          data: { number: "200" },
        });
        await expect(order.work.read(scope)).resolves.toMatchObject({
          workPricing: { mode: "fixed-result", price: "200" },
        });
        await expect(order.work.register(input)).resolves.toMatchObject({
          workPricing: { price: "200" },
        });
        await order.work.startServiceDiscussion(scope);
        if (scenario === "abandoned") {
          await order.cancelUnfulfilledWork(entity.id, scope.taskId);
          await expect(
            order.deleteCanceledWithoutPayment({
              id: entity.id,
              createdBefore: new Date(Date.now() + 60_000),
            }),
          ).resolves.toBeUndefined();
          await expect(
            order.findById({ id: entity.id }),
          ).resolves.toMatchObject({
            status: "canceled",
          });
          throw rollback;
        }
        const request = { ...scope, lines: [line] };
        await expect(order.work.invoiceCheckout(request)).rejects.toThrow(
          /draft/i,
        );
        const publish = (name: string) =>
          order.work.publishResult({
            ...scope,
            actorId: scope.customerId,
            operationKey: name,
            currencyId: currency.id,
            price: "200",
            original: {
              name,
              mimeType: "text/plain",
              bytes: Buffer.from(name + " original"),
            },
            preview: {
              name: "preview.txt",
              mimeType: "text/plain",
              bytes: Buffer.from(name + " protected draft"),
            },
          });
        const draft = await publish("design.txt");
        expect((await publish("design.txt")).id).toBe(draft.id);
        const grantedFiles = new Map<string, typeof scope>();
        const grant = async (
          { orderId, taskId, customerId, storeId }: typeof scope,
          ids: string[],
        ) => {
          for (const id of ids) {
            grantedFiles.set(id, { orderId, taskId, customerId, storeId });
          }
        };
        const reference = { ...scope, fileId: draft.id };
        await expect(
          order.work.releaseOrderFile(reference, grant),
        ).rejects.toThrow(/paid/);
        const unpaid = await order.work.read(scope);
        expect(unpaid.resultFileId).toBeNull();
        expect(unpaid.files.map((file) => file.id)).toEqual([draft.id]);
        expect(unpaid.files[0].releasedAt).toBeUndefined();
        expect(grantedFiles.size).toBe(0);
        const invoiceId = await order.work.requestFixedResultPayment(reference);
        expect(await order.work.requestFixedResultPayment(reference)).toBe(
          invoiceId,
        );
        const issued = (await order.work.invoiceCheckout(request))!;
        expect(issued.checkout).toMatchObject({
          fileId: draft.id,
          price: "200",
        });
        expect(issued.purchaseQuote?.charges).toMatchObject([
          { offerId: offer.id, amount: "200.00" },
        ]);
        await commerce.attribute.update({
          id: price.id,
          data: { number: "300" },
        });
        await expect(order.work.read(scope)).resolves.toMatchObject({
          workPricing: { mode: "fixed-result", price: "200" },
        });
        const [draftInvoice] = await db
          .select()
          .from(Invoice)
          .where(eq(Invoice.id, invoiceId));
        expect(draftInvoice).toMatchObject({
          status: "draft",
          provider: null,
          amount: 200,
        });
        const walletAttempt = await order.paymentIntent.prepareWalletPayment({
          amount: "200",
          currencyId: currency.id,
          invoiceId,
        });
        const [walletLink] = await db
          .select()
          .from(InvoiceLink)
          .where(eq(InvoiceLink.paymentIntentId, walletAttempt.id));
        expect(walletLink.invoiceId).toBe(invoiceId);
        await order.paymentIntent.finishWalletPayment({
          paymentIntentId: walletAttempt.id,
          invoiceId,
          amount: "200",
          receiptId: null,
        });
        const [reopened] = await db
          .select()
          .from(Invoice)
          .where(eq(Invoice.id, invoiceId));
        expect(reopened).toMatchObject({
          status: "draft",
          provider: null,
          amount: 200,
        });
        const [intent] = await db
          .insert(PaymentIntent)
          .values({ amount: 200 })
          .returning();
        const billing = order.paymentIntent;
        await billing.prepareCheckoutDispatch({
          id: intent.id,
          provider: "dummy",
          currencyId: currency.id,
          metadata: {
            issuedInvoiceId: invoiceId,
            ecommerceModule: {
              orders: [{ id: entity.id, orderWork: issued.checkout }],
            },
          },
        });
        const prepared = (await billing.findById({ id: intent.id }))!;
        if (lost) {
          await order.cancelUnfulfilledWork(entity.id, scope.taskId);
          const [closed] = await db
            .update(Order)
            .set({ paymentFailureCanceledAt: new Date() })
            .where(eq(Order.id, entity.id))
            .returning();
          const onPaymentSucceeded = jest.fn(async () => {});
          await expect(
            order.completePaymentStatus({
              id: closed.id,
              expectedStatus: closed.status,
              expectedUpdatedAt: closed.updatedAt,
              onPaymentSucceeded,
            }),
          ).resolves.toBeUndefined();
          expect(onPaymentSucceeded).not.toHaveBeenCalled();
          await expect(order.work.invoiceCheckout(request)).rejects.toThrow();
          expect(
            await order.repository.missingPayments(1000),
          ).not.toContainEqual({
            orderId: entity.id,
          });
        }
        const wrongAmount = { ...prepared, amount: 201 };
        await expect(
          billing.dummy({ entity: wrongAmount, action: "create" }),
        ).rejects.toThrow();
        const invoice = await billing.dummy({
          entity: prepared,
          action: "create",
        });
        expect(invoice.id).toBe(invoiceId);
        expect(issued.checkout.invoiceId).toBe(invoice.id);
        expect(invoice.status).toBe("paid");
        const links = await db
          .select()
          .from(InvoiceLink)
          .where(eq(InvoiceLink.paymentIntentId, intent.id));
        expect(links.map((link) => link.invoiceId)).toEqual([invoiceId]);
        await db.insert(OrderPaymentLink).values({
          orderId: entity.id,
          billingModulePaymentIntentId: intent.id,
        });
        if (lost) {
          expect(await order.repository.missingPayments(1000)).toContainEqual({
            orderId: entity.id,
          });
        }
        const paid = await order.work.confirmPayment(entity.id);
        expect(paid).toMatchObject({
          invoiceId: invoice.id,
          price: "200",
          fileId: draft.id,
        });
        expect(await order.work.confirmPayment(entity.id)).toEqual(paid);
        const files = [draft];
        if (lost) {
          await expect(
            order.work.releaseOrderFile(reference, grant),
          ).rejects.toThrow(/unavailable/);
          expect(grantedFiles.size).toBe(0);
          const canceled = await order.work.read(scope);
          expect(canceled).toMatchObject({
            state: "canceled",
            paid: { id: paid!.id },
            resultFileId: null,
          });
          expect(canceled.files[0].releasedAt).toBeUndefined();
          expect(
            await order.repository.missingPayments(1000),
          ).not.toContainEqual({
            orderId: entity.id,
          });
        } else {
          await order.work.releaseOrderFile(reference, grant);
          expect(grantedFiles).toEqual(
            new Map([[draft.originalFileId, scope]]),
          );
          await expect(order.work.read(scope)).resolves.toMatchObject({
            resultFileId: draft.originalFileId,
            files: [{ id: draft.id, releasedAt: expect.any(String) }],
          });
          const revision = await publish("revision.txt");
          files.push(revision);
          const revised = { ...scope, fileId: revision.id };
          await order.work.releaseOrderFile(revised, grant);
          expect(grantedFiles).toEqual(
            new Map([
              [draft.originalFileId, scope],
              [revision.originalFileId, scope],
            ]),
          );
          await expect(
            order.work.requestFixedResultPayment(revised),
          ).rejects.toThrow(/cannot request payment/);
          await order.work.completeService(scope);
          await expect(order.work.read(scope)).resolves.toMatchObject({
            state: "completed",
            paid: { id: paid!.id, price: "200" },
            resultFileId: revision.originalFileId,
            files: [
              { id: draft.id, releasedAt: expect.any(String) },
              { id: revision.id, releasedAt: expect.any(String) },
            ],
          });
        }
        for (const file of files) {
          for (const id of [file.previewFileId, file.originalFileId]) {
            await purgePrivateFileFixture(order.modules.fileStorage.file, {
              id,
            });
          }
        }
        throw rollback;
      }),
    ).rejects.toBe(rollback);
  },
);

it("reads the current offer formula and Store reserve for an open metered order", async () => {
  const commerce = commerceFixture();
  const rollback = new Error("Discard metered service fixtures");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const db = consistencyContext.getStore()!.database!;
      const [existing] = await db
        .select()
        .from(Currency)
        .where(eq(Currency.slug, "usd"));
      const usd =
        existing ??
        (
          await db
            .insert(Currency)
            .values({
              slug: "usd",
              symbol: "$",
              title: "US dollar",
              minorUnitDigits: 8,
            })
            .returning()
        )[0];
      const store = await commerce.store.create({
        data: { slug: randomUUID() },
      });
      const product = await commerce.product.create({
        data: { kind: "service", type: "one_off", slug: randomUUID() },
      });
      const offer = await commerce.storesToProducts.create({
        data: {
          storeId: store.id,
          productId: product.id,
          sku: randomUUID(),
          settings: { standalone: true, workPaymentMode: "metered" },
        },
      });
      const numberAttribute = async (
        slug: string,
        value: string,
        field: "number" | "formula",
        type: "price" | "feature",
        owner: "store" | "offer",
      ) => {
        const [savedKey] = await commerce.attributeKey.find({
          params: {
            filters: { and: [{ column: "slug", method: "eq", value: slug }] },
          },
        });
        const key =
          savedKey ??
          (await commerce.attributeKey.create({ data: { slug, field, type } }));
        const attribute = await commerce.attribute.create({
          data: { [field]: value, slug: randomUUID() },
        });
        await commerce.attributeKeysToAttributes.create({
          data: { attributeId: attribute.id, attributeKeyId: key.id },
        });
        if (type === "price")
          await commerce.attributesToBillingModuleCurrencies.create({
            data: {
              attributeId: attribute.id,
              billingModuleCurrencyId: usd.id,
            },
          });
        if (owner === "store") {
          await commerce.storesToAttributes.create({
            data: { storeId: store.id, attributeId: attribute.id },
          });
        } else {
          await commerce.storesToProductsToAttributes.create({
            data: { storesToProductsId: offer.id, attributeId: attribute.id },
          });
        }
        return attribute;
      };
      await numberAttribute(randomUUID(), "0", "number", "price", "offer");
      const formula = await numberAttribute(
        "price_formula",
        "provider_usd * (1 + work_markup_percent / 100)",
        "formula",
        "feature",
        "offer",
      );
      const markup = await numberAttribute(
        "work_markup_percent",
        "20",
        "number",
        "feature",
        "store",
      );
      const reserve = await numberAttribute(
        "work_request_reserve_usd",
        "2",
        "number",
        "feature",
        "store",
      );
      const order = await commerce.order.create({ data: {} });
      await commerce.ordersToProducts.createSelection({
        data: { orderId: order.id, offerId: offer.id, productId: product.id },
      });
      const scope = {
        orderId: order.id,
        storeId: store.id,
        customerId: randomUUID(),
        taskId: randomUUID(),
        kind: "individual-service" as const,
      };
      const work = commerce.order.work;
      const first = await work.register(scope);
      expect(work.tariff(first)).toMatchObject({
        reserveUsd: "2",
        inputs: { work_markup_percent: "20" },
      });
      await commerce.attribute.update({
        id: markup.id,
        data: { number: "40" },
      });
      expect(work.tariff(await work.read(scope))).toMatchObject({
        inputs: { work_markup_percent: "40" },
      });
      await commerce.attribute.update({
        id: formula.id,
        data: { formula: "provider_usd * 3" },
      });
      await commerce.attribute.update({
        id: reserve.id,
        data: { number: "5" },
      });
      expect(work.tariff(await work.findByOrder(order.id))).toMatchObject({
        formula: "provider_usd * 3",
        reserveUsd: "5",
        inputs: {},
      });
      await work.startServiceDiscussion(scope);
      await work.completeService(scope);
      await expect(
        work.statesForCustomer(scope.customerId, [order.id]),
      ).resolves.toEqual([{ orderId: order.id, state: "completed" }]);
      await expect(
        work.statesForCustomer(randomUUID(), [order.id]),
      ).resolves.toEqual([]);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});
