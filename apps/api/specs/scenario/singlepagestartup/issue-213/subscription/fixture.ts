import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { Table as Role } from "@sps/rbac/models/role/backend/repository/database";
import { Table as Attribute } from "@sps/ecommerce/models/attribute/backend/repository/database";
import { Table as AttributeKey } from "@sps/ecommerce/models/attribute-key/backend/repository/database";
import { cleanScenarioRecords } from "../../../test-utils/cleanup";
import { createCartOrder } from "../../issue-152/test-utils/fixtures";
import { ok } from "../api";
import { createCheckoutFixture, orderIds } from "../checkout/fixture";

export async function createDailySubscription(primary: URL, amount: number) {
  const cleanup: Array<() => Promise<unknown>> = [];
  try {
    const {
      buyer,
      product,
      cleanup: removeCheckout,
    } = await createCheckoutFixture(primary, amount);
    cleanup.push(removeCheckout);

    const insert = async (path: string, data: Record<string, unknown>) => {
      const { data: row } = await ok<{ data: { id: string } }>(primary, {
        method: "POST",
        operator: true,
        path,
        data,
      });
      return row.id;
    };
    // The checkout removes linked billing records together with their postings.
    // Until a link succeeds the record belongs to this fixture directly.
    const create = async (
      path: string,
      data: Record<string, unknown>,
      attach?: (id: string) => Promise<unknown>,
    ) => {
      const id = await insert(path, data);
      const remove = () =>
        ok(primary, {
          method: "DELETE",
          operator: true,
          path: `${path}/${id}`,
        });
      if (attach) {
        try {
          await attach(id);
        } catch (error) {
          cleanup.unshift(remove);
          throw error;
        }
      } else {
        cleanup.push(remove);
      }
      return id;
    };
    await ok(primary, {
      method: "PATCH",
      operator: true,
      path: `/api/ecommerce/products/${product.productId}`,
      data: { type: "subscription", kind: "digital" },
    });
    const slug = `scenario-daily-${randomUUID()}`;
    const roleId = await create("/api/rbac/roles", { slug, title: slug });
    await insert("/api/rbac/roles-to-ecommerce-module-products", {
      roleId,
      ecommerceModuleProductId: product.productId,
    });
    const attributeKeyId = await create("/api/ecommerce/attribute-keys", {
      slug,
      type: "interval",
      field: "string",
    });
    const attributeId = await create("/api/ecommerce/attributes", {
      string: { en: "day", ru: "day" },
    });
    await insert("/api/ecommerce/attribute-keys-to-attributes", {
      attributeId,
      attributeKeyId,
    });
    await insert("/api/ecommerce/products-to-attributes", {
      attributeId,
      productId: product.productId,
    });
    await createCartOrder({
      subjectId: buyer.id,
      jwt: buyer.jwt,
      productId: product.productId,
      storeId: product.storeId,
      currencyId: product.currencyId,
      quantity: 1,
    });
    const ids = await orderIds(buyer.id);
    expect(ids).toHaveLength(1);
    const [orderId] = ids;

    // Dummy checkout settles immediately. Supply only the pending payment
    // for an existing order so both callbacks can reach the same open invoice.
    const openInvoice = async (orderId: string, amount: number) => {
      const paymentIntentId = await create(
        "/api/billing/payment-intents",
        {
          amount,
          type: "one_off",
          interval: "day",
        },
        (id) =>
          insert("/api/ecommerce/orders-to-billing-module-payment-intents", {
            orderId,
            billingModulePaymentIntentId: id,
          }),
      );
      await insert("/api/billing/payment-intents-to-currencies", {
        paymentIntentId,
        currencyId: product.currencyId,
      });
      const invoiceId = await create(
        "/api/billing/invoices",
        {
          amount,
          status: "open",
          provider: "dummy",
          providerId: randomUUID(),
        },
        (invoiceId) =>
          insert("/api/billing/payment-intents-to-invoices", {
            paymentIntentId,
            invoiceId,
          }),
      );
      await ok(primary, {
        method: "PATCH",
        path: `/api/ecommerce/orders/${orderId}`,
        operator: true,
        data: { type: "history", status: "paying" },
      });
      return { orderId, invoiceId, amount };
    };
    cleanup.push(async () => {
      const db = getDrizzle({});
      const remaining = await Promise.all([
        db.$count(Role, eq(Role.id, roleId)),
        db.$count(AttributeKey, eq(AttributeKey.id, attributeKeyId)),
        db.$count(Attribute, eq(Attribute.id, attributeId)),
      ]);
      if (remaining.some(Boolean))
        throw new Error("The subscription role or interval is still present");
    });
    return {
      buyer,
      first: await openInvoice(orderId, amount),
      openInvoice,
      changePrice: (nextAmount: number) =>
        ok(primary, {
          method: "PATCH",
          operator: true,
          path: `/api/ecommerce/attributes/${product.attributeId}`,
          data: { number: String(nextAmount) },
        }),
      roleId,
      currencyId: product.currencyId,
      cleanup: () => cleanScenarioRecords(cleanup),
    };
  } catch (error) {
    await cleanScenarioRecords(cleanup);
    throw error;
  }
}
