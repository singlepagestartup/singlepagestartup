/**
 * BDD Suite: order retries and access to purchased products.
 * Given a buyer with an open, failed or paid order.
 * When the buyer retries checkout or the provider confirms payment again.
 * Then the buyer sees the right cart, charges and access for that purchase.
 */
import { route as offerRoute } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { route as productRoute } from "@sps/ecommerce/models/product/sdk/model";
import { purgeFixture } from "../../../../../../../../../../../../../../../tools/testing/purge-fixture";
import { Table as AssignmentCurrency } from "@sps/ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-currencies/backend/repository/database";
import { api as billingModuleInvoiceApi } from "@sps/billing/models/invoice/sdk/server";
import { api as billingModulePaymentIntentsToInvoicesApi } from "@sps/billing/relations/payment-intents-to-invoices/sdk/server";
import { Service as OrderLifecycleService } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/startup/lifecycle";
import { Table as BroadcastChannel } from "@sps/broadcast/models/channel/backend/repository/database";
import { OrderReceipts } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/startup/receipts";
import { Table as BroadcastMessage } from "@sps/broadcast/models/message/backend/repository/database";
import { Table as ChannelMessage } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";
import { api as broadcastModuleChannelApi } from "@sps/broadcast/models/channel/sdk/server";
import { api } from "@sps/rbac/models/subject/sdk/server";
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { route as widgetRoute } from "@sps/website-builder/models/widget/sdk/model";
import {
  configureSubjectRecordAccess,
  createService as createSubjectService,
} from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { Handler as ProviderWebhook } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/ecommerce-module/order/payment-intent/provider-webhook";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as Action } from "@sps/rbac/models/action/backend/repository/database";
import type { IEcommerceProductCheckoutInput } from "@sps/rbac/models/subject/sdk/model";
import { Table as PaymentLinks } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import { Table as Intents } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as Invoices } from "@sps/billing/models/invoice/backend/repository/database";
import { Table as InvoiceLinks } from "@sps/billing/relations/payment-intents-to-invoices/backend/repository/database";
import { Table as BillingWallet } from "@sps/billing/models/wallet/backend/repository/database";
import { Table as WalletOwners } from "@sps/rbac/relations/subjects-to-billing-module-wallets/backend/repository/database";
import { Table as Allocation } from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/repository/database";
import { Table as WalletAssignment } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database";
import { Table as WalletFunds } from "@sps/billing/relations/wallets-to-currencies/backend/repository/database";
import { Table as Denominations } from "@sps/billing/relations/transactions-to-currencies/backend/repository/database";
import { Table as ReceiptLinks } from "@sps/billing/relations/transactions-to-transactions/backend/repository/database";
import { Table as WalletReceipt } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as OrderLine } from "@sps/ecommerce/relations/orders-to-products/backend/repository/database";
import { Table as OrderLineReceipt } from "@sps/ecommerce/relations/orders-to-products-to-billing-module-transactions/backend/repository/database";
import { Handler as ProviderHandler } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/ecommerce-module/order/payment-intent/provider";
import { Service as Checkout } from "../../../../startup/ecommerce/order/checkout";
import { Service as RetryableIds } from "../../../../startup/ecommerce/order/retryable-ids";
import { walletProductRoleScope } from "../product-roles";
import {
  CRUDService,
  consistencyContext,
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import { createModule } from "../../../../module";
import { serviceBootstrap as ownersBootstrap } from "@sps/rbac/relations/subjects-to-ecommerce-module-orders/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as productRolesBootstrap } from "@sps/rbac/relations/roles-to-ecommerce-module-products/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as grantsBootstrap } from "@sps/rbac/relations/subjects-to-roles/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as profilesBootstrap } from "@sps/rbac/relations/subjects-to-social-module-profiles/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as identitiesBootstrap } from "@sps/rbac/relations/subjects-to-identities/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as storeBootstrap } from "@sps/ecommerce/models/store/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as storeOrdersBootstrap } from "@sps/ecommerce/relations/stores-to-orders/backend/app/api/src/lib/bootstrap";
import { Provider as KvProvider } from "@sps/providers-kv";
import {
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { logger, signJwt } from "@sps/backend-utils";
import {
  KV_PROVIDER,
  RBAC_JWT_SECRET,
  RBAC_SECRET_KEY,
} from "@sps/shared-utils";
import { Service as PasswordAuthentication } from "../../../../startup/authentication/email-and-password";
import { Handler as PasswordLogin } from "../../../../../controller/startup/authentication/email-and-password/authentication";
import { Service as MergeGuestCart } from "../../../../startup/ecommerce/order/merge-guest-cart";
import {
  purchaseActionId,
  purchaseIdentity,
  purchaseOperationType,
  purchaseRetentionMs,
  type IPurchaseOperationPayload,
} from "../purchase-attempt";
import {
  createOrderBootstrap,
  serviceBootstrap as orderBootstrap,
} from "@sps/ecommerce/models/order/backend/app/api/src/lib/bootstrap";
import { createService as createReservationService } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/app/api/src/lib/bootstrap";
import { Service as SubjectService } from "../../../../startup";
import { Service as ProductCheckout } from "../../../../startup/ecommerce/product/checkout";
import { Repository as SubjectRepository } from "../../../../../repository";
import { Configuration as SubjectConfiguration } from "../../../../../configuration";
import { Service as Proceed } from "../../../../startup/ecommerce/order/proceed";
import { Service as BuyerLinks } from "@sps/rbac/relations/subjects-to-ecommerce-module-orders/backend/app/api/src/lib/service";
import { Service as Grants } from "@sps/rbac/relations/subjects-to-roles/backend/app/api/src/lib/service";
import { Handler as PaymentCheck } from "@sps/ecommerce/models/order/backend/app/api/src/lib/controller/startup/find-by-id/check";
import { Handler as OrderUpdate } from "@sps/ecommerce/models/order/backend/app/api/src/lib/controller/startup/update";
import { db } from "@sps/providers-db";
import { and, eq, inArray, sql } from "drizzle-orm";
import { Service as ConfirmWalletPayment } from "../../../../startup/billing-module/wallet/id/order/id/payment/confirm";
import { Service as CheckoutWalletOptions } from "../../../../startup/ecommerce-module/order/id/wallet-option";
import { Service as OrderPayments } from "../../../../startup/ecommerce-module/order/id/payment/find";
import { Table as AttributeKeyTable } from "@sps/ecommerce/models/attribute-key/backend/repository/database";
import { createService as createOfferService } from "@sps/ecommerce/relations/stores-to-products/backend/app/api/src/lib/bootstrap";
import { Repository as OfferAttributeRepository } from "@sps/ecommerce/relations/stores-to-products-to-attributes/backend/app/api/src/lib/repository";
import { Configuration as OfferAttributeConfiguration } from "@sps/ecommerce/relations/stores-to-products-to-attributes/backend/app/api/src/lib/configuration";

let mockStripeClient: any;
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  STRIPE_SECRET_KEY: "sk_test_local_period_fixture",
  STRIPE_RETURN_URL: "https://fixture.test/payments/return",
  ALLOWED_BILLING_SERVICE_PROVIDERS: "dummy,stripe,paykeeper",
}));
jest.mock("stripe", () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => mockStripeClient),
}));

const paths = {
  store: "@sps/ecommerce/models/store",
  owners: "@sps/rbac/relations/subjects-to-ecommerce-module-orders",
  stores: "@sps/ecommerce/relations/stores-to-orders",
  productRoles: "@sps/rbac/relations/roles-to-ecommerce-module-products",
  grants: "@sps/rbac/relations/subjects-to-roles",
  profiles: "@sps/rbac/relations/subjects-to-social-module-profiles",
  identities: "@sps/rbac/relations/subjects-to-identities",
  offerLinks:
    "@sps/ecommerce/relations/stores-to-products-to-stores-to-products",
};

const cleanup: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  jest.restoreAllMocks();
  const failures: unknown[] = [];
  for (const remove of cleanup.splice(0).reverse()) {
    try {
      await remove();
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length) {
    throw new AggregateError(
      failures,
      "Failed to remove payment retry fixtures",
    );
  }
});
afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

function where(column: string, value: string) {
  return {
    params: { filters: { and: [{ column, method: "eq" as const, value }] } },
  };
}

function track(service: any, onCreate?: (id: string) => void) {
  const create = service.create.bind(service);
  jest.spyOn(service, "create").mockImplementation(async (props: any) => {
    const entity = await create(props);
    if (entity?.id) {
      onCreate?.(entity.id);
      cleanup.push(async () => {
        await purgeFixture(service.repository, entity.id);
      });
    }
    return entity;
  });
  return service;
}

function trackPurchase(input: {
  id: string;
  productId: string;
  data: IEcommerceProductCheckoutInput;
}) {
  const identity = purchaseIdentity(input.id, input.productId, input.data);
  if (!identity) {
    throw new Error("Missing purchase fixture request ID");
  }
  const id = purchaseActionId(identity.key);
  cleanup.push(() => db.delete(Action).where(eq(Action.id, id)));
  return id;
}

interface IFixtureOptions {
  walletDeposit?: boolean;
  period?: "minute" | "day" | "month";
}

async function fixture(
  type = "one_off",
  { walletDeposit = false, period = "day" }: IFixtureOptions = {},
) {
  const suffix = randomUUID();
  const subjectRepository = new SubjectRepository(new SubjectConfiguration());
  const subjects = track(new CRUDService(subjectRepository));
  const buyer = await subjects.create({
    data: { slug: `retry-buyer-${suffix}` },
  });
  const stranger = await subjects.create({
    data: { slug: `retry-stranger-${suffix}` },
  });
  const services: Record<string, any> = {};
  for (const [key, path] of Object.entries(paths)) {
    const { Repository } = await import(
      `${path}/backend/app/api/src/lib/repository`
    );
    const { Configuration } = await import(
      `${path}/backend/app/api/src/lib/configuration`
    );
    const repository = new Repository(new Configuration());
    let service: any = new CRUDService(repository);
    if (key === "owners") service = new BuyerLinks(repository);
    if (key === "grants") {
      service = new Grants(repository);
    }
    services[key] = track(service);
  }
  let orderAppBootstrap: ReturnType<typeof createOrderBootstrap>;
  const assembly = createAppAssembly(
    ({ overrideService, overrideServiceWith }) => {
      overrideServiceWith(orderBootstrap, (scope) =>
        orderAppBootstrap.createService(scope),
      );
      overrideService(ownersBootstrap, services.owners);
      overrideService(productRolesBootstrap, services.productRoles);
      overrideService(grantsBootstrap, services.grants);
      overrideService(profilesBootstrap, services.profiles);
      overrideService(identitiesBootstrap, services.identities);
      overrideService(storeBootstrap, services.store);
      overrideService(storeOrdersBootstrap, services.stores);
    },
  );
  for (const service of Object.values(services)) {
    service.withAppAssembly(assembly);
  }
  services.role = track(assembly.getOrCreate(createModule).role);
  // The factory also creates concrete permissions for fixture wallets.
  // Purging a role alone removes its links but leaves the routes public.
  track(services.role.module.permission);
  orderAppBootstrap = createOrderBootstrap(createReservationService(assembly));
  configureSubjectRecordAccess(assembly);
  const { app: orderApp } = await orderAppBootstrap.bootstrap(assembly);
  const effectKeys: string[] = [];
  const trackOrder = (id: string) => {
    effectKeys.push(`receipt:${id}`, `notification:${id}`);
  };
  const order = track(orderApp.controller.service, trackOrder) as any;
  cleanup.push(async () => {
    if (effectKeys.length) {
      const deliveries = db
        .select({ id: ChannelMessage.messageId })
        .from(ChannelMessage)
        .innerJoin(
          BroadcastChannel,
          eq(BroadcastChannel.id, ChannelMessage.channelId),
        )
        .where(
          and(
            eq(BroadcastChannel.slug, "ecommerce-order-payment-effects"),
            inArray(ChannelMessage.deliveryKey, effectKeys),
          ),
        );
      await db
        .delete(BroadcastMessage)
        .where(inArray(BroadcastMessage.id, deliveries));
    }
  });
  const createNextPeriodCart = order.createNextPeriodCart.bind(order);
  jest
    .spyOn(order, "createNextPeriodCart")
    .mockImplementation(async (props: any) => {
      const next = await createNextPeriodCart(props);
      trackOrder(next.id);
      cleanup.push(async () => {
        await purgeFixture(order.repository, next.id);
      });
      return next;
    });
  // Receipt rendering and notifications are external to payment/Role delivery.
  jest.spyOn(order.modules.fileStorage.file, "find").mockResolvedValue([]);
  jest.spyOn(logger, "error").mockImplementation((message, context: any) => {
    throw context?.error ?? new Error(String(message));
  });
  const product = track(order.module.product);
  const attribute = track(product.module.attribute);
  const attributeKey = track(
    assembly.getOrCreate(createModules).ecommerce.attributeKey,
  );
  const productAttributes = track(product.module.productsToAttributes);
  const attributeKeys = track(attributeKey.module.attributeKeysToAttributes);
  const attributeCurrencies = track(
    attribute.module.attributesToBillingModuleCurrencies,
  );
  const currency = track(order.modules.billing.currency);
  const intents = track(order.paymentIntent);
  const externalPayments = order.modules.billing.transaction;
  const recordPayment =
    externalPayments.recordProviderPayment.bind(externalPayments);
  const recordedIds = new Set<string>();
  jest
    .spyOn(externalPayments, "recordProviderPayment")
    .mockImplementation(async (props: any) => {
      const receipt = await recordPayment(props);
      if (!recordedIds.has(receipt.id)) {
        recordedIds.add(receipt.id);
        cleanup.push(() =>
          db.delete(WalletReceipt).where(eq(WalletReceipt.id, receipt.id)),
        );
      }
      return receipt;
    });
  const invoices = track(order.modules.billing.invoice);
  const intentInvoices = track(order.modules.billing.paymentIntentsToInvoices);
  const intentCurrencies = track(
    order.modules.billing.paymentIntentsToCurrencies,
  );
  const lines = track(order.module.ordersToProducts);
  const orderCurrencies = track(order.module.ordersToBillingModuleCurrencies);
  const orderIntents = track(order.ordersToBillingModulePaymentIntents);
  const offers = track(createOfferService(assembly));
  const offerAttributes = track(
    new CRUDService(
      new OfferAttributeRepository(new OfferAttributeConfiguration(), assembly),
    ),
  );
  const [ruble] = walletDeposit
    ? await currency.find(where("slug", "rub"))
    : [];
  const money =
    ruble ??
    (await currency.create({
      data: {
        slug: walletDeposit ? "rub" : `retry-money-${suffix}`,
        title: "Retry fixture",
        symbol: "T",
      },
    }));
  const item = await product.create({
    data: { slug: `retry-product-${suffix}`, type, kind: "digital" },
  });
  const store = await services.store.create({
    data: { slug: `retry-store-${suffix}` },
  });
  const role = await services.role.create({
    data: {
      slug: `retry-role-${suffix}`,
      title: `Purchased fixture role ${suffix}`,
    },
  });
  await services.productRoles.create({
    data: { roleId: role.id, ecommerceModuleProductId: item.id },
  });
  const priceKey = await attributeKey.create({
    data: { slug: `retry-price-${suffix}`, type: "price", field: "number" },
  });
  const price = await attribute.create({
    data: { number: walletDeposit ? "100.25" : "100" },
  });
  await productAttributes.create({
    data: { productId: item.id, attributeId: price.id },
  });
  await attributeKeys.create({
    data: { attributeKeyId: priceKey.id, attributeId: price.id },
  });
  await attributeCurrencies.create({
    data: { attributeId: price.id, billingModuleCurrencyId: money.id },
  });
  for (const [slug, text] of [
    ["price_formula", "unit_price * quantity"],
    ["formula_version", "v1"],
  ]) {
    const field = slug === "price_formula" ? "formula" : "string";
    await db
      .insert(AttributeKeyTable)
      .values({ slug, field })
      .onConflictDoNothing();
    const [key] = await db
      .select()
      .from(AttributeKeyTable)
      .where(eq(AttributeKeyTable.slug, slug));
    const value = await attribute.create({
      data: field === "formula" ? { formula: text } : { string: { en: text } },
    });
    await attributeKeys.create({
      data: { attributeKeyId: key.id, attributeId: value.id },
    });
    await productAttributes.create({
      data: { productId: item.id, attributeId: value.id },
    });
  }
  async function publish(productId: string, offerId: string) {
    // The test storefront is published to guests as well as signed-in buyers.
    const paths = [productRoute + "/" + productId, offerRoute + "/" + offerId];
    const permissions = services.role.module.permission;
    await permissions.ensureRecordReads(paths);
    cleanup.push(() => permissions.removeRecordPermissions(paths));
  }
  const attachOffer = async (productId: string) => {
    const offer = await offers.create({
      data: {
        productId,
        storeId: store.id,
        sku: `retry-offer-${randomUUID()}`,
        ...(walletDeposit && { settings: { walletDeposit: true } }),
      },
    });
    await offerAttributes.create({
      data: { storesToProductsId: offer.id, attributeId: price.id },
    });
    await publish(productId, offer.id);
    return offer;
  };
  await attachOffer(item.id);
  if (type === "subscription") {
    const intervalKey = await attributeKey.create({
      data: { slug: `retry-interval-${suffix}`, type: "interval" },
    });
    const interval = await attribute.create({
      data: { string: { en: period, ru: period } },
    });
    await productAttributes.create({
      data: { productId: item.id, attributeId: interval.id },
    });
    await attributeKeys.create({
      data: { attributeKeyId: intervalKey.id, attributeId: interval.id },
    });
  }
  const module = assembly.getOrCreate(createModule);
  const modules = assembly.getOrCreate(createModules);
  const proceed: Proceed = new Proceed({
    repository: subjectRepository,
    module,
    modules,
    notify: (props) => subject.notify(props),
    ecommerceProductCheckout: async () => {
      throw new Error("Unexpected automatic checkout");
    },
  });
  jest.spyOn(proceed, "notifyAdmin").mockResolvedValue(undefined);
  jest.spyOn(proceed, "notifyOrderOwner").mockResolvedValue(undefined);
  const createFixtureSubject = (Subject = SubjectService) =>
    new Subject(
      subjectRepository,
      {} as any,
      createSubjectService(assembly).isAuthorizedService,
      proceed,
      {} as any,
    ).withAppAssembly(assembly);
  const subject = createFixtureSubject();
  subject.configureRoleRevocation();

  // SDK self-HTTP uses the actual Order routes, without a listening server.
  const http = new Hono().route("/api/ecommerce/orders", orderApp.hono);
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input as any, init);
    if (
      !new URL(request.url).pathname.startsWith("/api/ecommerce/orders") &&
      !new URL(request.url).pathname.startsWith("/api/billing/") &&
      !new URL(request.url).pathname.startsWith(
        "/api/rbac/subjects/ecommerce-module/orders/payment-intents/",
      )
    ) {
      throw new Error(
        `Unexpected fixture request: ${request.method} ${new URL(request.url).pathname}`,
      );
    }
    return http.fetch(request);
  });
  const check = async (id: string) => {
    const response = await http.request(`/api/ecommerce/orders/${id}/check`, {
      method: "POST",
    });
    expect(response.status).toBe(200);
  };
  const productGrants = (subjectId = buyer.id) =>
    services.grants.find({
      params: {
        filters: {
          and: [
            { column: "subjectId", method: "eq", value: subjectId },
            { column: "roleId", method: "eq", value: role.id },
          ],
        },
      },
    });
  const cartsFor = async (subjectId = buyer.id) => {
    const owners = await services.owners.find(where("subjectId", subjectId));
    return order.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: owners.map((link: any) => link.ecommerceModuleOrderId),
            },
            { column: "type", method: "eq", value: "cart" },
            { column: "status", method: "eq", value: "new" },
          ],
        },
      },
    });
  };
  const createCart = async (
    productId = item.id,
    subjectId = buyer.id,
    quantity = 1,
  ) => {
    await subject.ecommerceModuleOrderCreate({
      subjectId,
      productId,
      storeId: store.id,
      quantity,
      billingModuleCurrencyId: money.id,
    });
    const carts = await cartsFor(subjectId);
    expect(carts).toHaveLength(1);
    return carts[0];
  };
  const graph = async (id: string) => {
    const [entity, products, stores, currencies, owners] = await Promise.all([
      order.findById({ id }),
      lines.findSelection(where("orderId", id)),
      services.stores.find(where("orderId", id)),
      orderCurrencies.find(where("orderId", id)),
      services.owners.find(where("ecommerceModuleOrderId", id)),
    ]);
    return { entity, products, stores, currencies, owners };
  };
  const attachPayment = async (
    orderId: string,
    status = "processing",
    invoiceStatus = "open",
  ) => {
    const currentLines = await lines.findSelection(where("orderId", orderId));
    const prepared = await offers.quote(
      order.module.ordersToProducts.offerSelection(currentLines, money.id),
    );
    if (prepared.amount === null || prepared.issues.length) {
      throw new Error("Fixture payment has no accepted offer quote");
    }
    const amount = Number(prepared.amount);
    const intent = await intents.create({
      data: {
        amount,
        status,
        type: "one_off",
        interval: type === "subscription" ? period : null,
      },
    });
    const invoice = await invoices.create({
      data: { amount, status: invoiceStatus, provider: "dummy" },
    });
    await intentInvoices.create({
      data: { paymentIntentId: intent.id, invoiceId: invoice.id },
    });
    await intentCurrencies.create({
      data: { paymentIntentId: intent.id, currencyId: money.id },
    });
    for (const charge of prepared.charges) {
      const line = currentLines.find((line) => line.id === charge.lineId)!;
      await orderIntents.createSelection({
        data: {
          orderId,
          billingModulePaymentIntentId: intent.id,
          orderLineId: line.id,
          offerId: charge.offerId,
          reservationQuantity: charge.quantity,
          reservationStatus:
            status === "failed"
              ? "released"
              : status === "succeeded"
                ? "consumed"
                : "held",
          purchaseSnapshot: {
            version: 1,
            currencyId: money.id,
            amount: charge.amount,
            orderAmount: prepared.amount,
            purchaseType: type,
            interval: type === "subscription" ? period : undefined,
            parentLineId: line.parentLineId,
            quoteVersion: prepared.version,
            quoteExpiresAt: prepared.expiresAt,
            charge,
            destination: prepared.destination ?? {},
          },
        },
      });
    }
    await order.update({
      id: orderId,
      data: { type: "history", status: "paying" },
    });
    return { intent, invoice };
  };
  const settle = async (invoiceId: string) => {
    const invoice = await invoices.findById({ id: invoiceId });
    return intents.settlePayment({
      invoiceId,
      provider: "dummy",
      amount: invoice.amount,
    });
  };
  const createAlternativeProduct = async () => {
    const alternative = await product.create({
      data: {
        slug: `retry-alternative-${randomUUID()}`,
        type,
        kind: "digital",
      },
    });
    const attributes = await productAttributes.find(
      where("productId", item.id),
    );
    for (const link of attributes) {
      await productAttributes.create({
        data: { productId: alternative.id, attributeId: link.attributeId },
      });
    }
    await services.productRoles.create({
      data: { roleId: role.id, ecommerceModuleProductId: alternative.id },
    });
    await attachOffer(alternative.id);
    return alternative;
  };
  return {
    http,
    subjectRepository,
    price,
    money,
    buyer,
    stranger,
    subject,
    createFixtureSubject,
    publish,
    proceed,
    services,
    order,
    lines,
    role,
    attributeKey,
    attribute,
    intents,
    invoices,
    createCart,
    attachPayment,
    productGrants,
    check,
    settle,
    createAlternativeProduct,
    cartsFor,
    graph,
    offers,
    offerAttributes,
    item,
    store,
  };
}

it("keeps the original product and merchant of an accepted payment", async () => {
  const f = await fixture();
  const order = await f.createCart();
  const { intent } = await f.attachPayment(order.id);
  const [offer] = await f.offers.find(where("productId", f.item.id));
  const allocations = f.order.ordersToBillingModulePaymentIntents;
  const [accepted] = await allocations.findSelection(
    where("billingModulePaymentIntentId", intent.id),
  );
  expect(accepted.purchaseSnapshot.charge).toMatchObject({
    productId: f.item.id,
    storeId: f.store.id,
  });
  const alternative = await f.createAlternativeProduct();
  await expect(
    f.offers.update({ id: offer.id, data: { productId: alternative.id } }),
  ).rejects.toThrow("accepted payment");
  const refreshed = await allocations.findByIdSelection({ id: accepted.id });
  expect(refreshed?.purchaseSnapshot).toEqual(accepted.purchaseSnapshot);
  expect(await f.offers.findById({ id: offer.id })).toMatchObject({
    productId: f.item.id,
    storeId: f.store.id,
  });
});

async function freshCheckout() {
  const subjectRepository = new SubjectRepository(new SubjectConfiguration());
  const subjects = new CRUDService(subjectRepository);
  let orderAppBootstrap: ReturnType<typeof createOrderBootstrap>;
  const assembly = createAppAssembly(({ overrideServiceWith }) => {
    overrideServiceWith(orderBootstrap, (scope) =>
      orderAppBootstrap.createService(scope),
    );
  });
  orderAppBootstrap = createOrderBootstrap(createReservationService(assembly));
  configureSubjectRecordAccess(assembly);
  await orderAppBootstrap.bootstrap(assembly);
  const module = assembly.getOrCreate(createModule);
  const modules = assembly.getOrCreate(createModules);
  jest
    .spyOn(modules.ecommerce.storesToProducts, "quoteMany")
    .mockRejectedValue(new Error("Recovery must not re-quote"));
  const paymentRecords = new RetryableIds({ module, modules });
  return new Checkout({
    repository: subjectRepository,
    assertPaymentStage: async () => {},
    findById: ({ id }) => subjects.findById({ id }),
    settledOrderIds: (input) => paymentRecords.settledIds(input),
    module,
    modules,
  });
}

async function committedPreparedCheckout(
  f: Awaited<ReturnType<typeof fixture>>,
) {
  const cart = await f.createCart();
  const input = {
    id: f.buyer.id,
    provider: "stripe",
    email: "original@example.test",
    comment: "Original buyer terms",
    ecommerceModule: { orders: [{ id: cart.id }] },
  };
  const lock = f.subjectRepository.withSubjectLock.bind(f.subjectRepository);
  let depth = 0;
  const crash = jest
    .spyOn(f.subjectRepository, "withSubjectLock")
    .mockImplementation(async (scope, run) => {
      const outer = depth++ === 0;
      try {
        const result = await lock(scope, run);
        if (outer) {
          throw new Error("simulated-process-stop-after-reservation-commit");
        }
        return result;
      } finally {
        depth--;
      }
    });
  jest
    .spyOn(broadcastModuleChannelApi, "pushMessage")
    .mockResolvedValue({} as any);
  const provider = jest.spyOn(api, "ecommerceModuleOrderPaymentProvider");
  await expect(f.subject.ecommerceOrderCheckout(input)).rejects.toThrow(
    "simulated-process-stop-after-reservation-commit",
  );
  crash.mockRestore();
  expect(provider).not.toHaveBeenCalled();
  provider.mockRestore();
  expect(consistencyContext.getStore()?.database).toBeUndefined();
  const allocations =
    await f.order.ordersToBillingModulePaymentIntents.findSelection(
      where("orderId", cart.id),
    );
  expect(allocations).toHaveLength(1);
  const intent = await f.intents.findById({
    id: allocations[0].billingModulePaymentIntentId,
  });
  expect(intent).toMatchObject({
    checkoutDispatchState: "prepared",
    checkoutProvider: "stripe",
    checkoutCurrencyId: f.money.id,
    amount: 100,
  });
  expect(allocations[0]).toMatchObject({
    reservationStatus: "held",
    reservationQuantity: 1,
    purchaseSnapshot: { amount: "100.00", currencyId: f.money.id },
  });
  expect(
    await f.order.modules.billing.paymentIntentsToInvoices.find(
      where("paymentIntentId", intent.id),
    ),
  ).toEqual([]);
  return { cart, input, intent, allocations };
}

function installProviderRoutes(f: Awaited<ReturnType<typeof fixture>>) {
  f.http.post(
    "/api/rbac/subjects/ecommerce-module/orders/payment-intents/:uuid/providers/:provider",
    (c, next) =>
      new ProviderHandler(
        f.subject.ecommerceModuleOrderPaymentDispatch,
      ).execute(c, next),
  );
  f.http.post("/api/billing/payment-intents-to-currencies", async (c) => {
    const body = await c.req.parseBody();
    const result =
      await f.order.modules.billing.paymentIntentsToCurrencies.create({
        data: JSON.parse(String(body.data)),
      });
    return c.json({ data: result }, 201);
  });
}

it("recovers a direct purchase across cart and provider response interruptions", async () => {
  const f = await fixture();
  const input = {
    id: f.buyer.id,
    productId: f.item.id,
    data: {
      requestId: randomUUID(),
      provider: "stripe",
      email: "purchase@example.test",
      billingModuleCurrencyId: f.money.id,
    },
  };
  trackPurchase(input);
  jest.spyOn(f.intents, "isProviderAllowed").mockReturnValue(true);
  jest
    .spyOn(broadcastModuleChannelApi, "pushMessage")
    .mockResolvedValue(undefined);
  const interruptedCheckout = jest
    .spyOn(f.subject, "ecommerceOrderCheckout")
    .mockRejectedValueOnce(
      new Error("Checkout stopped after committing the cart"),
    );
  await expect(f.subject.ecommerceProductCheckout(input)).rejects.toThrow(
    "Checkout stopped after committing the cart",
  );
  const [cart] = await f.cartsFor();
  expect(cart).toBeDefined();
  interruptedCheckout.mockRestore();
  const adapter = jest
    .spyOn(f.subject.modules.ecommerce.order.paymentIntent, "stripe")
    .mockImplementation(async (props) => {
      if (props.action !== "create") {
        throw new Error("Unexpected webhook during checkout");
      }
      const { entity } = props;
      const invoice = await f.subject.modules.billing.invoice.create({
        data: {
          amount: entity.amount,
          provider: "stripe",
          status: "open",
          paymentUrl: "https://fixture.test/direct-purchase",
        },
      });
      await f.subject.modules.billing.paymentIntentsToInvoices.create({
        data: { paymentIntentId: entity.id, invoiceId: invoice.id },
      });
      return invoice;
    });
  installProviderRoutes(f);
  const providerRequest = api.ecommerceModuleOrderPaymentProvider.bind(api);
  jest
    .spyOn(api, "ecommerceModuleOrderPaymentProvider")
    .mockImplementationOnce(async (request) => {
      await providerRequest(request);
      throw new Error("Provider response lost");
    });
  await expect(f.subject.ecommerceProductCheckout(input)).rejects.toThrow(
    "Provider response lost",
  );
  const owners = await f.services.owners.find(where("subjectId", f.buyer.id));
  expect(owners).toEqual([
    expect.objectContaining({ ecommerceModuleOrderId: cart.id }),
  ]);
  const [payment] =
    await f.order.ordersToBillingModulePaymentIntents.findSelection(
      where("orderId", cart.id),
    );
  const [linkedInvoice] =
    await f.order.modules.billing.paymentIntentsToInvoices.find(
      where("paymentIntentId", payment.billingModulePaymentIntentId),
    );
  const quote = jest
    .spyOn(f.offers, "quote")
    .mockRejectedValue(new Error("Catalog is offline"));
  await expect(
    f.subject.ecommerceProductCheckout(input),
  ).resolves.toMatchObject({
    billingModule: {
      invoices: [{ id: linkedInvoice.invoiceId, amount: 100, status: "open" }],
    },
  });
  expect(quote).not.toHaveBeenCalled();
  expect(adapter).toHaveBeenCalledTimes(1);
  await expect(
    f.subject.ecommerceProductCheckout({
      ...input,
      data: { ...input.data, email: "different@example.test" },
    }),
  ).rejects.toThrow("Purchase request terms changed");
  await expect(
    f.subject.ecommerceProductCheckout({ ...input, id: f.stranger.id }),
  ).rejects.toThrow("Catalog is offline");
  expect(adapter).toHaveBeenCalledTimes(1);
});

it("rejects a changed or removed purchase cart before reaching the provider", async () => {
  const f = await fixture();
  const input = {
    id: f.buyer.id,
    productId: f.item.id,
    data: {
      requestId: randomUUID(),
      provider: "dummy",
      email: "purchase@example.test",
      billingModuleCurrencyId: f.money.id,
    },
  };
  const actionId = trackPurchase(input);
  jest.spyOn(f.intents, "isProviderAllowed").mockReturnValue(true);
  const checkout = jest
    .spyOn(f.subject, "ecommerceOrderCheckout")
    .mockRejectedValueOnce(new Error("Checkout interrupted"));
  await expect(f.subject.ecommerceProductCheckout(input)).rejects.toThrow(
    "Checkout interrupted",
  );
  checkout.mockRestore();
  const [cart] = await f.cartsFor();
  const [line] = (await f.graph(cart.id)).products;
  await f.lines.updateSelection({
    id: line.id,
    data: { quantity: line.quantity + 1 },
  });
  const provider = jest.spyOn(api, "ecommerceModuleOrderPaymentProvider");
  await expect(f.subject.ecommerceProductCheckout(input)).rejects.toThrow(
    "Purchase cart changed",
  );
  const earliestExpiry = Date.now() + purchaseRetentionMs;
  await f.subject.ecommerceModuleOrderMutateCart({
    subjectId: f.buyer.id,
    orderId: cart.id,
  });
  await expect(f.subject.ecommerceProductCheckout(input)).rejects.toThrow(
    "Purchase attempt was canceled",
  );
  const operation =
    await f.subject.module.action.findOperation<IPurchaseOperationPayload>({
      id: actionId,
      type: purchaseOperationType,
    });
  expect(operation?.payload).toEqual({
    type: purchaseOperationType,
    canceled: true,
  });
  expect(operation?.expiresAt?.getTime()).toBeGreaterThanOrEqual(
    earliestExpiry,
  );
  expect(operation?.expiresAt?.getTime()).toBeLessThanOrEqual(
    Date.now() + purchaseRetentionMs,
  );
  expect(await f.order.findById({ id: cart.id })).toBeUndefined();
  expect(await f.cartsFor()).toHaveLength(0);
  expect(provider).not.toHaveBeenCalled();
});

it("replays inherited and overridden Startup checkout without changing the saved store or invoice", async () => {
  const f = await fixture();
  const requiredRequestId = "fixture-requires-purchase-request";
  const [defaultOffer] = await f.offers.find(where("storeId", f.store.id));
  const configuredStore = await f.services.store.create({
    data: {
      slug: `retry-configured-store-${randomUUID()}`,
      variant: requiredRequestId,
    },
  });
  const configuredOffer = await f.offers.create({
    data: {
      productId: f.item.id,
      storeId: configuredStore.id,
      sku: `retry-configured-offer-${randomUUID()}`,
    },
  });
  await f.offerAttributes.create({
    data: { storesToProductsId: configuredOffer.id, attributeId: f.price.id },
  });

  await f.publish(f.item.id, configuredOffer.id);

  class ConfiguredProductCheckout extends ProductCheckout {
    override async execute(input: Parameters<ProductCheckout["execute"]>[0]) {
      if (input.data.storeId && !input.data.requestId) {
        const store = await this.service.modules.ecommerce.store.findById({
          id: input.data.storeId,
        });
        if (store?.variant === requiredRequestId) {
          throw new Error(
            "Validation error. This store requires a purchase request ID",
          );
        }
      }
      return super.execute(input);
    }
  }
  class ConfiguredSubject extends SubjectService {
    protected override getEcommerceProductCheckoutService() {
      return new ConfiguredProductCheckout(this);
    }
  }
  const configuredSubject = f.createFixtureSubject(ConfiguredSubject);

  const intent = f.subject.modules.ecommerce.order.paymentIntent;
  const billing = f.subject.modules.billing;
  jest.spyOn(intent, "isProviderAllowed").mockReturnValue(true);
  jest
    .spyOn(broadcastModuleChannelApi, "pushMessage")
    .mockResolvedValue(undefined);
  const adapter = jest
    .spyOn(intent, "stripe")
    .mockImplementation(async (props) => {
      if (props.action !== "create") {
        throw new Error("Unexpected webhook during checkout");
      }
      const invoice = await billing.invoice.create({
        data: {
          amount: props.entity.amount,
          provider: "stripe",
          status: "open",
          paymentUrl: `https://fixture.test/store-purchase/${props.entity.id}`,
        },
      });
      await billing.paymentIntentsToInvoices.create({
        data: { paymentIntentId: props.entity.id, invoiceId: invoice.id },
      });
      return invoice;
    });
  installProviderRoutes(f);

  const inheritedInput = {
    id: f.buyer.id,
    productId: f.item.id,
    data: {
      requestId: randomUUID(),
      provider: "stripe",
      email: "purchase@example.test",
      storeId: f.store.id,
      offerId: defaultOffer.id,
      billingModuleCurrencyId: f.money.id,
    },
  };
  const configuredInput = {
    ...inheritedInput,
    data: {
      ...inheritedInput.data,
      requestId: randomUUID(),
      storeId: configuredStore.id,
      offerId: configuredOffer.id,
      quantity: 2,
    },
  };
  trackPurchase(inheritedInput);
  trackPurchase(configuredInput);
  await expect(
    configuredSubject.ecommerceProductCheckout({
      ...configuredInput,
      data: { ...configuredInput.data, requestId: undefined },
    }),
  ).rejects.toThrow("This store requires a purchase request ID");
  expect(adapter).not.toHaveBeenCalled();

  const original = await f.subject.ecommerceProductCheckout(inheritedInput);
  await expect(
    configuredSubject.ecommerceProductCheckout({
      ...configuredInput,
      data: {
        ...configuredInput.data,
        requestId: inheritedInput.data.requestId,
      },
    }),
  ).rejects.toThrow("Purchase request terms changed");
  const configured =
    await configuredSubject.ecommerceProductCheckout(configuredInput);
  expect(original.billingModule.invoices).toEqual([
    expect.objectContaining({ amount: 100 }),
  ]);
  expect(configured.billingModule.invoices).toEqual([
    expect.objectContaining({ amount: 200 }),
  ]);
  expect(configured.billingModule.invoices[0].id).not.toBe(
    original.billingModule.invoices[0].id,
  );

  const quote = jest
    .spyOn(f.offers, "quote")
    .mockRejectedValue(new Error("Catalog is offline"));
  const quoteMany = jest
    .spyOn(f.offers, "quoteMany")
    .mockRejectedValue(new Error("Catalog is offline"));
  await expect(
    configuredSubject.ecommerceProductCheckout(inheritedInput),
  ).resolves.toEqual(original);
  await expect(
    configuredSubject.ecommerceProductCheckout(configuredInput),
  ).resolves.toEqual(configured);
  expect(quote).not.toHaveBeenCalled();
  expect(quoteMany).not.toHaveBeenCalled();
  expect(adapter).toHaveBeenCalledTimes(2);

  const owners = await f.services.owners.find(where("subjectId", f.buyer.id));
  expect(owners).toHaveLength(2);
  const orders = await Promise.all(
    owners.map((owner: { ecommerceModuleOrderId: string }) =>
      f.graph(owner.ecommerceModuleOrderId),
    ),
  );
  expect(orders).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        stores: [expect.objectContaining({ storeId: f.store.id })],
        products: [
          expect.objectContaining({ offerId: defaultOffer.id, quantity: 1 }),
        ],
      }),
      expect.objectContaining({
        stores: [expect.objectContaining({ storeId: configuredStore.id })],
        products: [
          expect.objectContaining({ offerId: configuredOffer.id, quantity: 2 }),
        ],
      }),
    ]),
  );
});

it.each([
  { provider: "stripe", deposit: false },
  { provider: "stripe", deposit: true },
  { provider: "dummy", deposit: true },
])(
  "records one external purchase after repeated $provider webhooks (wallet deposit $deposit)",
  async ({ provider, deposit }) => {
    const f = await fixture("one_off", { walletDeposit: deposit });
    const amount = deposit ? 100.25 : 100;
    const cents = deposit ? 10025 : 10000;
    const order = await f.createCart();
    const billing = f.subject.modules.billing;
    const ecommerce = f.subject.modules.ecommerce;
    track(ecommerce.ordersToBillingModulePaymentIntentsToBillingModuleWallets);
    let depositWalletId: string | undefined;
    let otherWalletId: string | undefined;
    if (deposit) {
      const wallets = track(billing.wallet);
      const owners = track(f.subject.module.subjectsToBillingModuleWallets);
      const walletIds: string[] = [];
      for (const { ownerId, workPayout, merchant } of [
        { ownerId: f.buyer.id },
        { ownerId: f.buyer.id },
        { ownerId: f.stranger.id },
        { ownerId: f.buyer.id, workPayout: true },
        { ownerId: f.buyer.id, merchant: true },
      ]) {
        const wallet = await wallets.create({
          data: { currencyMode: "single", allowedCurrencyIds: [f.money.id] },
        });
        await owners.create({
          data: {
            subjectId: ownerId,
            workPayout,
            billingModuleWalletId: wallet.id,
            variant: "secondary",
          },
        });
        await ecommerce.storesToBillingModuleWallets.assign({
          storeId: f.store.id,
          walletId: wallet.id,
          role: "servicing",
        });
        if (merchant) {
          await ecommerce.storesToBillingModuleWallets.assign({
            storeId: f.store.id,
            walletId: wallet.id,
            role: "work-funding",
            currencyId: f.money.id,
          });
        }
        walletIds.push(wallet.id);
      }
      depositWalletId = walletIds[1];
      otherWalletId = walletIds[0];
      cleanup.push(async () => {
        await db.transaction(async (tx) => {
          const deposits = await tx
            .select({
              id: OrderLineReceipt.id,
              transactionId: OrderLineReceipt.billingModuleTransactionId,
            })
            .from(OrderLineReceipt)
            .innerJoin(
              OrderLine,
              eq(OrderLine.id, OrderLineReceipt.ordersToProductsId),
            )
            .where(
              and(
                eq(OrderLine.orderId, order.id),
                eq(OrderLineReceipt.variant, "wallet-deposit"),
              ),
            );
          if (!deposits.length) {
            return;
          }
          await tx.delete(OrderLineReceipt).where(
            inArray(
              OrderLineReceipt.id,
              deposits.map(({ id }) => id),
            ),
          );
          await tx.delete(WalletReceipt).where(
            inArray(
              WalletReceipt.id,
              deposits.map(({ transactionId }) => transactionId),
            ),
          );
        });
        await db
          .delete(AssignmentCurrency)
          .where(
            inArray(
              AssignmentCurrency.storesToBillingModuleWalletsId,
              db
                .select({ id: WalletAssignment.id })
                .from(WalletAssignment)
                .where(eq(WalletAssignment.storeId, f.store.id)),
            ),
          );
        await db
          .delete(WalletAssignment)
          .where(eq(WalletAssignment.storeId, f.store.id));
        await db
          .delete(WalletFunds)
          .where(inArray(WalletFunds.walletId, walletIds));
      });
      const providerGate = jest
        .spyOn(f.intents, "isProviderAllowed")
        .mockReturnValue(false);
      for (const unavailable of ["dummy", "wallet"]) {
        await expect(
          f.subject.ecommerceOrderCheckout({
            id: f.buyer.id,
            provider: unavailable,
            email: "buyer@example.test",
            depositWalletId,
            ecommerceModule: { orders: [{ id: order.id }] },
          }),
        ).rejects.toThrow("unavailable for wallet deposits");
      }
      providerGate.mockRestore();
      for (const invalid of [undefined, ...walletIds.slice(2)]) {
        await expect(
          f.subject.ecommerceOrderCheckout({
            id: f.buyer.id,
            provider: "stripe",
            email: "buyer@example.test",
            depositWalletId: invalid,
            ecommerceModule: { orders: [{ id: order.id }] },
          }),
        ).rejects.toThrow("eligible wallet");
      }
    }
    const accountSubject = configureSubjectRecordAccess(createAppAssembly());
    const identity = await track(f.subject.module.identity).create({
      data: { email: randomUUID() + "@example.test" },
    });
    await f.services.identities.create({
      data: { subjectId: f.buyer.id, identityId: identity.id },
    });
    const revenue = () =>
      ecommerce.storesToBillingModuleWallets.current({
        storeId: f.store.id,
        role: "revenue",
        currencyId: f.money.id,
      });
    expect(await revenue()).toEqual([]);
    expect(
      await new CheckoutWalletOptions(accountSubject).execute(f.buyer.id, {
        orderId: order.id,
        currencyId: f.money.id,
      }),
    ).toBeNull();

    const sessionId = "cs_" + randomUUID().replaceAll("-", "");
    const event = {
      id: "evt_" + randomUUID().replaceAll("-", ""),
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: sessionId,
          object: "checkout.session",
          status: "complete",
          payment_status: "paid",
          amount_total: cents,
          payment_intent: {
            id: "pi_" + order.id,
            status: "succeeded",
            currency: f.money.slug,
            amount_received: cents,
            latest_charge: {
              id: "ch_" + order.id,
              amount_captured: cents,
              status: "succeeded",
              currency: f.money.slug,
              payment_intent: "pi_" + order.id,
              balance_transaction: "txn_" + order.id,
            },
          },
          currency: f.money.slug,
        },
      },
    };
    const createSession = jest.fn().mockResolvedValue({
      id: sessionId,
      url: "https://checkout.example/pay",
    });
    mockStripeClient = {
      products: {
        search: jest.fn().mockResolvedValue({ data: [{ id: "product" }] }),
      },
      prices: {
        list: jest
          .fn()
          .mockResolvedValue({ data: [{ id: "price", unit_amount: cents }] }),
      },
      checkout: { sessions: { create: createSession } },
      events: { retrieve: jest.fn().mockResolvedValue(event) },
    };
    jest
      .spyOn(broadcastModuleChannelApi, "pushMessage")
      .mockResolvedValue({} as any);
    jest.spyOn(f.intents, "isProviderAllowed").mockReturnValue(true);
    installProviderRoutes(f);
    const webhook = new ProviderWebhook(
      f.intents,
      f.subject.ecommerceModuleOrderStripePayment,
    );
    const webhookRoute =
      "/api/rbac/subjects/ecommerce-module/orders/payment-intents";
    f.http.post(webhookRoute + "/:provider/webhook", (c, next) =>
      webhook.execute(c, next),
    );
    if (provider === "dummy") {
      jest
        .spyOn(billingModuleInvoiceApi, "create")
        .mockImplementation(async (props) =>
          f.invoices.create({ data: props.data }),
        );
      jest
        .spyOn(billingModuleInvoiceApi, "find")
        .mockImplementation(async (props) => f.invoices.find(props));
      jest
        .spyOn(billingModulePaymentIntentsToInvoicesApi, "create")
        .mockImplementation(async (props) =>
          billing.paymentIntentsToInvoices.create({ data: props.data }),
        );
    }
    const result = await f.subject.ecommerceOrderCheckout({
      id: f.buyer.id,
      provider,
      depositWalletId,
      email: "buyer@example.test",
      ecommerceModule: { orders: [{ id: order.id }] },
    });
    expect(createSession).toHaveBeenCalledTimes(provider === "stripe" ? 1 : 0);
    expect(result.billingModule.invoices).toHaveLength(1);
    const [invoice] = result.billingModule.invoices;
    expect(invoice).toMatchObject({
      provider,
      ...(provider === "stripe" && { providerId: sessionId }),
      amount,
      status: provider === "dummy" ? "paid" : "open",
    });
    if (otherWalletId && provider === "stripe") {
      await expect(
        f.subject.ecommerceOrderCheckout({
          id: f.buyer.id,
          provider: "stripe",
          depositWalletId: otherWalletId,
          email: "buyer@example.test",
          ecommerceModule: { orders: [{ id: order.id }] },
        }),
      ).rejects.toThrow("different deposit wallet");
    }
    if (depositWalletId) {
      expect(
        await billing.walletsToCurrencies.total(depositWalletId, f.money.id),
      ).toBe(provider === "dummy" ? String(amount) : "0");
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await f.http.request(
        webhookRoute + "/" + provider + "/webhook",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(provider === "dummy" && {
              "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY!,
            }),
          },
          body: JSON.stringify(
            provider === "dummy"
              ? { data: { id: invoice.id } }
              : { id: event.id },
          ),
        },
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        data: provider === "dummy" ? { ok: true } : { received: true },
      });
      await f.check(order.id);
      await f.proceed.execute({ subjectId: f.buyer.id });
    }
    if (depositWalletId && otherWalletId) {
      expect(
        await billing.walletsToCurrencies.total(depositWalletId, f.money.id),
      ).toBe(String(amount));
      expect(
        await billing.walletsToCurrencies.total(otherWalletId, f.money.id),
      ).toBe("0");
      const [link] =
        await f.order.ordersToBillingModulePaymentIntents.findSelection(
          where("orderId", order.id),
        );
      expect(
        (
          await ecommerce.ordersToBillingModulePaymentIntents.walletsByAllocation(
            [link.id],
          )
        ).get(link.id),
      ).toBe(depositWalletId);
      expect(link.depositCreditedAt).toBeTruthy();
      const allocations = f.order.ordersToBillingModulePaymentIntents;
      const replacement = {
        ...link.purchaseSnapshot!,
        amount: "0",
      };
      await expect(
        allocations.create({
          data: { ...link, purchaseSnapshot: replacement },
        }),
      ).rejects.toThrow("Only order checkout");
      await expect(
        allocations.update({
          id: link.id,
          data: { purchaseSnapshot: replacement },
        }),
      ).rejects.toThrow("cannot be edited");
      await expect(
        allocations.update({ id: link.id, data: { depositCreditedAt: null } }),
      ).rejects.toThrow("cannot be edited");
      await expect(allocations.delete({ id: link.id })).rejects.toThrow(
        "cannot be deleted",
      );
      const deposits =
        await ecommerce.ordersToProductsToBillingModuleTransactions.find(
          where("ordersToProductsId", link.orderLineId!),
        );
      expect(deposits).toHaveLength(1);
      expect(deposits[0].variant).toBe("wallet-deposit");
      const receipt = await billing.transaction.findByIdReceipt({
        id: deposits[0].billingModuleTransactionId,
      });
      expect(receipt?.operationKey).toBeTruthy();
      expect(receipt?.operationKey).not.toBe(link.orderLineId);
      await expect(
        billing.transaction.creditExternal({
          walletId: otherWalletId,
          currencyId: f.money.id,
          operationKey: receipt!.operationKey!,
          purpose: provider === "dummy" ? "test-deposit" : "card-deposit",
          amount: String(amount),
        }),
      ).rejects.toThrow("different terms");
      expect(receipt?.walletPosting).toMatchObject({
        purpose: provider === "dummy" ? "test-deposit" : "card-deposit",
        movements: [],
        totals: [
          {
            walletId: depositWalletId,
            credited: String(amount),
            debited: "0",
            net: String(amount),
          },
        ],
      });
    }
    expect(mockStripeClient.events.retrieve).toHaveBeenCalledTimes(
      provider === "stripe" ? 2 : 0,
    );
    expect(await f.productGrants()).toHaveLength(1);
    expect((await f.invoices.findById({ id: invoice.id })).status).toBe("paid");
    expect(
      await new OrderPayments(accountSubject).execute(f.buyer.id, {
        orderId: order.id,
      }),
    ).toEqual([
      expect.objectContaining({
        source: "external",
        purpose: "purchase",
        invoiceId: invoice.id,
        receiptId: expect.any(String),
        transactionId: expect.any(String),
        ...(provider === "stripe" && {
          providerPaymentId: "pi_" + order.id,
          providerChargeId: "ch_" + order.id,
          providerBalanceTransactionId: "txn_" + order.id,
        }),
        amount: String(amount),
        currencyId: f.money.id,
      }),
    ]);
    expect(
      await ecommerce.ordersToBillingModuleTransactions.find(
        where("orderId", order.id),
      ),
    ).toHaveLength(0);
    const wallets =
      await f.subject.module.subjectsToBillingModuleWallets.accessible(
        f.buyer.id,
      );
    expect(
      (
        await billing.transaction.listWalletOperations(
          wallets.map((owner) => owner.billingModuleWalletId),
        )
      ).items,
    ).toHaveLength(deposit ? 1 : 0);
    expect(await revenue()).toEqual([]);
  },
);

it("shows each order's accepted share of one provider charge after the webhook is replayed", async () => {
  const f = await fixture();
  const first = await f.createCart();
  await f.order.update({
    id: first.id,
    data: { type: "history", status: "paying" },
  });
  const second = await f.createCart(
    (await f.createAlternativeProduct()).id,
    f.buyer.id,
    2,
  );
  await f.order.update({ id: first.id, data: { type: "cart", status: "new" } });
  const sessionId = "cs_" + randomUUID();
  const chargeId = "ch_" + randomUUID();
  const paymentId = "pi_" + randomUUID();
  const balanceId = "txn_" + randomUUID();
  const event = {
    id: "evt_" + randomUUID().replaceAll("-", ""),
    object: "event",
    type: "checkout.session.completed",
    data: {
      object: {
        id: sessionId,
        object: "checkout.session",
        status: "complete",
        payment_status: "paid",
        currency: f.money.slug,
        amount_total: 30000,
        payment_intent: paymentId,
      },
    },
  };
  mockStripeClient = {
    products: {
      search: jest.fn().mockResolvedValue({ data: [{ id: "prod" }] }),
    },
    prices: {
      list: jest
        .fn()
        .mockResolvedValue({ data: [{ id: "price", unit_amount: 30000 }] }),
    },
    checkout: {
      sessions: {
        create: jest.fn().mockResolvedValue({
          id: sessionId,
          url: "https://checkout.example/pay",
        }),
      },
    },
    events: { retrieve: jest.fn().mockResolvedValue(event) },
    paymentIntents: {
      retrieve: jest.fn().mockResolvedValue({
        id: paymentId,
        currency: f.money.slug,
        status: "succeeded",
        amount_received: 30000,
        latest_charge: {
          id: chargeId,
          amount_captured: 30000,
          currency: f.money.slug,
          status: "succeeded",
          payment_intent: paymentId,
          balance_transaction: null,
        },
      }),
    },
  };
  jest
    .spyOn(broadcastModuleChannelApi, "pushMessage")
    .mockResolvedValue({} as any);
  jest.spyOn(f.intents, "isProviderAllowed").mockReturnValue(true);
  installProviderRoutes(f);
  const result = await f.subject.ecommerceOrderCheckout({
    id: f.buyer.id,
    provider: "stripe",
    email: "buyer@example.test",
    ecommerceModule: { orders: [{ id: first.id }, { id: second.id }] },
  });
  const [invoice] = result.billingModule.invoices;
  expect(invoice.amount).toBe(300);
  const received = async () =>
    f.subject.ecommerceModuleOrderStripePayment.webhook(
      (await f.intents.getStripePaymentEvent(event.id))!,
    );
  await received();
  await received();
  mockStripeClient.events.retrieve.mockResolvedValue({
    id: event.id,
    object: "event",
    type: "charge.updated",
    data: {
      object: {
        id: chargeId,
        object: "charge",
        status: "succeeded",
        payment_intent: paymentId,
        amount_captured: 30000,
        currency: f.money.slug,
        balance_transaction: balanceId,
      },
    },
  });
  await received();
  const { billing, ecommerce } = f.subject.modules;
  const entries = await billing.invoicesToTransactions.find(
    where("invoiceId", invoice.id),
  );
  expect(entries).toHaveLength(1);
  const payment = await billing.transaction.findByIdReceipt({
    id: entries[0].transactionId,
  });
  expect(payment).toMatchObject({
    kind: "payment",
    providerConfirmation: paymentId,
    providerChargeId: chargeId,
    providerBalanceTransactionId: balanceId,
  });
  for (const [orderId, amount] of [
    [first.id, "100"],
    [second.id, "200"],
  ]) {
    const history = await ecommerce.order.walletSettlement.history({
      orderId,
      includeExpenses: false,
    });
    expect(history.items).toHaveLength(1);
    expect(history.items[0]).toMatchObject({
      source: "external",
      amount,
      invoiceId: invoice.id,
      transactionId: entries[0].transactionId,
      providerPaymentId: paymentId,
      providerChargeId: chargeId,
      providerBalanceTransactionId: balanceId,
    });
    expect(history.totals[f.money.id].paid).toBe(amount);
  }
});

async function verifyWalletCheckout(abortFirstAttempt: boolean) {
  const f = await fixture();
  const order = await f.createCart();
  const { billing, ecommerce } = f.subject.modules;
  const wallets = track(billing.wallet);
  const wallet = () =>
    wallets.create({
      data: { currencyMode: "single", allowedCurrencyIds: [f.money.id] },
    });
  const buyerWallet = await wallet();
  const storeWallet = await wallet();
  const issuedInvoices: string[] = [];
  const issue = billing.invoice.createWalletInvoice.bind(billing.invoice);
  jest
    .spyOn(billing.invoice, "createWalletInvoice")
    .mockImplementation(async (amount) => {
      const invoice = await issue(amount);
      issuedInvoices.push(invoice.id);
      return invoice;
    });
  cleanup.push(async () => {
    if (issuedInvoices.length)
      await db.delete(Invoices).where(inArray(Invoices.id, issuedInvoices));
    const paymentIntents = db
      .select({ id: PaymentLinks.billingModulePaymentIntentId })
      .from(PaymentLinks)
      .where(
        and(
          eq(PaymentLinks.orderId, order.id),
          eq(PaymentLinks.variant, "wallet-checkout"),
        ),
      );
    await db
      .delete(Invoices)
      .where(
        inArray(
          Invoices.id,
          db
            .select({ id: InvoiceLinks.invoiceId })
            .from(InvoiceLinks)
            .where(inArray(InvoiceLinks.paymentIntentId, paymentIntents)),
        ),
      );
    await db.delete(Intents).where(inArray(Intents.id, paymentIntents));
    await db.delete(Allocation).where(eq(Allocation.orderId, order.id));
    const transactionIds = db
      .select({ id: Denominations.transactionId })
      .from(Denominations)
      .where(eq(Denominations.currencyId, f.money.id));
    await db
      .delete(ReceiptLinks)
      .where(inArray(ReceiptLinks.sourceTransactionId, transactionIds));
    await db
      .delete(WalletReceipt)
      .where(inArray(WalletReceipt.id, transactionIds));
    await db
      .delete(AssignmentCurrency)
      .where(
        inArray(
          AssignmentCurrency.storesToBillingModuleWalletsId,
          db
            .select({ id: WalletAssignment.id })
            .from(WalletAssignment)
            .where(eq(WalletAssignment.storeId, f.store.id)),
        ),
      );
    await db
      .delete(WalletAssignment)
      .where(eq(WalletAssignment.storeId, f.store.id));
    await db.delete(WalletFunds).where(eq(WalletFunds.currencyId, f.money.id));
  });
  const assignments = ecommerce.storesToBillingModuleWallets;
  const ownership = track(f.subject.module.subjectsToBillingModuleWallets);
  for (const [walletId, ownerId] of [
    [buyerWallet.id, f.buyer.id],
    [storeWallet.id, f.stranger.id],
  ]) {
    await ownership.create({
      data: {
        subjectId: ownerId,
        billingModuleWalletId: walletId,
        variant: "secondary",
      },
    });
    await assignments.assign({
      storeId: f.store.id,
      walletId,
      role: "servicing",
    });
  }
  await assignments.assign({
    storeId: f.store.id,
    walletId: storeWallet.id,
    role: "revenue",
    currencyId: f.money.id,
  });
  await billing.walletsToCurrencies.applyDelta(
    buyerWallet.id,
    f.money.id,
    "250",
  );
  const input = {
    customerId: f.buyer.id,
    payerWalletId: buyerWallet.id,
    currencyId: f.money.id,
    orderId: order.id,
  };
  const settlement = ecommerce.order.walletSettlement;
  const initial = await settlement.prepare(input);
  const [line] = (await f.graph(order.id)).products;
  await f.subject.ecommerceModuleOrderMutateCart({
    subjectId: f.buyer.id,
    orderId: order.id,
    lines: [{ id: line.id, quantity: 2 }],
  });
  await expect(
    settlement.pay({
      ...input,
      paymentIntentId: initial.id,
      operationKey: randomUUID(),
    }),
  ).rejects.toThrow("Cart or accepted work changed");
  const quotes = [
    await settlement.prepare(input),
    await settlement.prepare(input),
  ];
  expect(quotes[0]).toMatchObject({ amount: "200" });
  expect(quotes[0].id).not.toBe(initial.id);
  expect(quotes[1].id).toBe(quotes[0].id);
  const attempts =
    await ecommerce.order.ordersToBillingModulePaymentIntents.walletCheckouts({
      orderIds: [order.id],
    });
  const canceled = attempts.find(({ terms }) => terms.id === initial.id);
  expect(canceled?.status).toBe("canceled");
  expect(
    await billing.invoice.findById({ id: canceled!.invoiceId }),
  ).toMatchObject({
    status: "canceled",
  });
  if (abortFirstAttempt) {
    const identity = await track(f.subject.module.identity).create({
      data: { email: randomUUID() + "@example.test" },
    });
    await f.services.identities.create({
      data: { subjectId: f.buyer.id, identityId: identity.id },
    });
    const accounts = new ConfirmWalletPayment(
      configureSubjectRecordAccess(createAppAssembly()),
      f.proceed,
    );
    const command = {
      orderId: order.id,
      walletId: buyerWallet.id,
      currencyId: f.money.id,
      paymentIntentId: quotes[0].id,
      operationKey: randomUUID(),
    };
    const pay = () => accounts.execute(f.buyer.id, command);
    jest
      .spyOn(broadcastModuleChannelApi, "pushMessage")
      .mockResolvedValue({} as any);
    jest
      .spyOn(f.proceed, "fulfillPaidOrderInTransaction")
      .mockImplementationOnce(async () => {
        await consistencyContext
          .getStore()!
          .database!.execute(
            sql`DO $$ BEGIN RAISE EXCEPTION 'fixture transaction abort' USING ERRCODE = '40P01'; END; $$`,
          );
        throw new Error(
          "Expected PostgreSQL to abort the checkout transaction",
        );
      });
    await expect(pay()).rejects.toMatchObject({ cause: { code: "40P01" } });
    expect(
      await billing.walletsToCurrencies.total(buyerWallet.id, f.money.id),
    ).toBe("250");
    expect(
      await billing.walletsToCurrencies.total(storeWallet.id, f.money.id),
    ).toBe("0");
    const prepared = attempts.find(
      ({ terms }) => terms.id === command.paymentIntentId,
    )!;
    expect(
      (await billing.invoice.findById({ id: prepared.invoiceId }))?.status,
    ).toBe("draft");
    expect(
      await billing.invoicesToTransactions.find(
        where("invoiceId", prepared.invoiceId),
      ),
    ).toHaveLength(0);
    const paid = await pay();
    expect(paid).toMatchObject({
      receiptId: expect.any(String),
      paymentIntentId: command.paymentIntentId,
    });
    expect(await pay()).toEqual(paid);
  } else {
    const results = await Promise.allSettled(
      quotes.map((q) =>
        settlement.pay({
          ...input,
          paymentIntentId: q.id,
          operationKey: randomUUID(),
        }),
      ),
    );
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(results).toContainEqual({
      status: "rejected",
      reason: expect.objectContaining({
        message: expect.stringContaining("payment attempt"),
      }),
    });
  }
  expect(
    await billing.walletsToCurrencies.total(buyerWallet.id, f.money.id),
  ).toBe("50");
  expect(
    await billing.walletsToCurrencies.total(storeWallet.id, f.money.id),
  ).toBe("200");
  const { items: receipts } = await billing.transaction.listWalletOperations([
    buyerWallet.id,
  ]);
  expect(receipts).toHaveLength(1);
  const history = await settlement.history({
    orderId: order.id,
    includeExpenses: false,
  });
  expect(history.items).toEqual([
    expect.objectContaining({
      purpose: "purchase",
      transactionId: receipts[0].id,
      amount: "200",
    }),
  ]);
}

it("posts only one buyer debit when two simultaneous wallet checkouts use distinct keys for one order", () =>
  verifyWalletCheckout(false));
it("retries wallet checkout with the same key after a database abort", () =>
  verifyWalletCheckout(true));

async function privateArticleForProduct(
  f: Awaited<ReturnType<typeof fixture>>,
) {
  const marker = randomUUID();
  const article = await f.subject.modules.blog.article.create({
    data: {
      slug: "private-" + marker,
      adminTitle: marker,
      variant: "overview-with-private-content-default",
    },
  });
  const placements =
    f.subject.modules.blog.articlesToWebsiteBuilderModuleWidgets;
  const { placement, widget } = await placements.createPrivateTextWidget({
    articleId: article.id,
    orderIndex: 0,
    title: {},
    description: {
      en: JSON.stringify({
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: marker }] },
        ],
      }),
    },
  });
  await f.subject.publicationGrants.setPlacementRoles(
    [placement],
    [f.role.id],
    true,
  );
  const route = `${widgetRoute}/${widget.id}`;
  const authorize = async (subjectId: string) => {
    const value = await signJwt(
      { subjectId, type: "access", lifetimeInSeconds: 300 },
      RBAC_JWT_SECRET!,
    );
    return f.subject.isAuthorizedService.execute({
      permission: { type: "HTTP", method: "GET", route },
      authorization: { value },
    });
  };
  const verify = async (allowed: boolean) => {
    if (allowed) {
      await expect(authorize(f.buyer.id)).resolves.toEqual({
        ok: true,
        public: false,
      });
      const unlocked = await f.subject.modules.websiteBuilder.widget.findById({
        id: widget.id,
      });
      expect(unlocked?.description?.en).toContain(marker);
    } else {
      await expect(authorize(f.buyer.id)).rejects.toThrow("Permission error");
    }
    await expect(authorize(f.stranger.id)).rejects.toThrow("Permission error");
  };
  await verify(false);
  return verify;
}

/**
 * BDD Scenario: access to a paid article after the buyer stops renewal.
 * Given: a reader paid for one interval and canceled the next charge.
 * When: the order is checked one millisecond before its deadline and at it.
 * Then: the buyer keeps access until the deadline. The stranger never has it.
 */
it.each([
  ["minute", "2027-12-31T23:59:00", "2028-01-01T00:00:00"],
  ["month", "2028-02-01T10:00:00", "2028-03-01T10:00:00"],
] as const)(
  "preserves the buyer's private article until the exact %s subscription deadline",
  async (interval, start, end) => {
    const rollback = new Error("Rollback subscription deadline");
    let orderId: string | undefined;
    try {
      await withConsistencyTransaction(db, async () => {
        const f = await fixture("subscription", { period: interval });
        const verifyAccess = await privateArticleForProduct(f);
        const cart = await f.createCart();
        orderId = cart.id;
        const { invoice } = await f.attachPayment(cart.id);
        await f.settle(invoice.id);
        await f.check(cart.id);

        // Only the business clock moves. Database I/O and timeouts stay live.
        jest.useFakeTimers({
          now: new Date(start),
          doNotFake: [
            "clearImmediate",
            "clearInterval",
            "clearTimeout",
            "hrtime",
            "nextTick",
            "performance",
            "queueMicrotask",
            "setImmediate",
            "setInterval",
            "setTimeout",
          ],
        });
        const subjectId = f.buyer.id;
        const read = () => f.order.findById({ id: cart.id });
        const period = {
          subscriptionPeriodInvoiceId: invoice.id,
          subscriptionPeriodStartsAt: new Date(start),
          subscriptionPeriodEndsAt: new Date(end),
        };
        await f.proceed.execute({ subjectId });
        await expect(read()).resolves.toMatchObject({
          ...period,
          status: "delivering",
        });
        await f.subject.ecommerceModuleOrderCancelSubscriptionRenewal({
          subjectId,
          orderId: cart.id,
        });
        const check = async () => {
          await f.check(cart.id);
          await f.proceed.execute({ subjectId });
        };
        jest.setSystemTime(new Date(end).getTime() - 1);
        await check();
        await expect(read()).resolves.toMatchObject({
          ...period,
          status: "requested_cancelation",
        });
        await verifyAccess(true);
        await expect(f.productGrants()).resolves.toMatchObject([
          { roleId: f.role.id },
        ]);

        jest.setSystemTime(new Date(end));
        await check();
        await verifyAccess(false);
        await expect(f.productGrants()).resolves.toEqual([]);
        await expect(read()).resolves.toMatchObject({
          ...period,
          status: "canceled",
          subscriptionRevokedAt: expect.any(Date),
        });
        throw rollback;
      });
      throw new Error("Subscription deadline fixture unexpectedly committed");
    } catch (error) {
      if (error !== rollback) throw error;
    } finally {
      jest.useRealTimers();
    }
    expect(orderId).toBeDefined();
    expect(await db.$count(Order, eq(Order.id, orderId!))).toBe(0);
  },
);

it("renews paid subscriptions once from the original wallet, respects cancellation and rolls back its synthetic records", async () => {
  const rollback = new Error("rollback wallet subscription fixture");
  let fixtureIds:
    | { currencyId: string; originalOrderId: string; walletId: string }
    | undefined;
  await expect(
    withConsistencyTransaction(db, async () => {
      const f = await fixture("subscription");
      const verifyAccess = await privateArticleForProduct(f);
      const source = await f.createCart();
      const { billing, ecommerce } = f.subject.modules;
      const wallet = () =>
        billing.wallet.create({
          data: { currencyMode: "single", allowedCurrencyIds: [f.money.id] },
        });
      const payer = await wallet();
      const alternative = await wallet();
      const recipient = await wallet();
      fixtureIds = {
        currencyId: f.money.id,
        originalOrderId: source.id,
        walletId: payer.id,
      };
      for (const [walletId, subjectId] of [
        [payer.id, f.buyer.id],
        [alternative.id, f.buyer.id],
        [recipient.id, f.stranger.id],
      ]) {
        await f.subject.module.subjectsToBillingModuleWallets.create({
          data: {
            subjectId,
            billingModuleWalletId: walletId,
            variant: "secondary",
          },
        });
        await ecommerce.storesToBillingModuleWallets.assign({
          storeId: f.store.id,
          walletId,
          role: "servicing",
        });
      }
      await ecommerce.storesToBillingModuleWallets.assign({
        storeId: f.store.id,
        walletId: recipient.id,
        currencyId: f.money.id,
        role: "revenue",
      });
      await billing.walletsToCurrencies.applyDelta(payer.id, f.money.id, "150");
      await billing.walletsToCurrencies.applyDelta(
        alternative.id,
        f.money.id,
        "1000",
      );
      const input = {
        customerId: f.buyer.id,
        payerWalletId: payer.id,
        orderId: source.id,
        currencyId: f.money.id,
      };
      const quote = await ecommerce.order.walletSettlement.prepare({
        ...input,
        subscriptionSnapshot: () =>
          walletProductRoleScope(f.subject, source.id),
      });
      expect(quote).toMatchObject({ interval: "day", debit: "100" });
      await ecommerce.order.walletSettlement.pay(
        {
          ...input,
          paymentIntentId: quote.id,
          operationKey: randomUUID(),
        },
        {
          onPaid: async (orderId) => {
            await expect(
              f.proceed.fulfillPaidOrderInTransaction({
                subjectId: f.buyer.id,
                orderId,
              }),
            ).resolves.toMatchObject({ accepted: true });
          },
        },
      );
      const first = await ecommerce.order.findById({ id: source.id });
      expect(first).toMatchObject({
        status: "delivering",
        subscriptionPeriodInvoiceId: expect.any(String),
      });
      expect(await f.productGrants()).toHaveLength(1);
      await verifyAccess(true);
      const scope = { subjectId: f.buyer.id, orderId: source.id };
      const before = await f.subject.ecommerceModuleOrderRenewal(scope);
      const successorId = before.orderId!;
      expect(successorId).toBeDefined();
      expect(await ecommerce.order.findById({ id: successorId })).toMatchObject(
        { status: "new", subscriptionPeriodInvoiceId: null },
      );
      expect(
        await billing.walletsToCurrencies.total(payer.id, f.money.id),
      ).toBe("50");

      const transaction = consistencyContext.getStore()!.database!;
      const due = new Date(Date.now() - 1_000);
      await transaction
        .update(Order)
        .set({
          subscriptionPeriodStartsAt: new Date(due.getTime() - 86_400_000),
          subscriptionPeriodEndsAt: due,
        })
        .where(eq(Order.id, source.id));
      await ecommerce.order.expireSubscriptionPeriod({
        id: source.id,
        expectedInvoiceId: first!.subscriptionPeriodInvoiceId!,
        expectedEndsAt: due.toISOString(),
      });
      const [oldRoleMapping] = await f.services.productRoles.find(
        where("ecommerceModuleProductId", f.item.id),
      );
      await f.services.productRoles.delete({ id: oldRoleMapping.id });
      await f.proceed.delivered({
        order: { id: source.id },
        subjectToEcommerceModuleOrder: {
          subjectId: f.buyer.id,
          ecommerceModuleOrderId: source.id,
        },
      });
      await expect(
        f.subject.ecommerceModuleOrderRenewal(scope),
      ).resolves.toMatchObject({ orderId: successorId });
      expect(await ecommerce.order.findById({ id: source.id })).toMatchObject({
        status: "expired",
      });
      expect(await f.productGrants()).toHaveLength(0);
      await verifyAccess(false);
      await f.services.productRoles.create({
        data: { ecommerceModuleProductId: f.item.id, roleId: f.role.id },
      });
      // Restoring the accepted mapping permits renewal, but the original wallet still has too little.
      await expect(
        f.subject.ecommerceModuleOrderRenewal(scope),
      ).resolves.toEqual({ orderId: successorId });
      await verifyAccess(false);
      expect(await ecommerce.order.findById({ id: successorId })).toMatchObject(
        { status: "new", subscriptionPeriodInvoiceId: null },
      );
      expect(
        await billing.walletsToCurrencies.total(payer.id, f.money.id),
      ).toBe("50");
      expect(
        await billing.walletsToCurrencies.total(alternative.id, f.money.id),
      ).toBe("1000");

      await billing.walletsToCurrencies.applyDelta(payer.id, f.money.id, "160");
      for (const _ of [1, 2]) {
        await expect(
          f.subject.ecommerceModuleOrderRenewal(scope),
        ).resolves.toMatchObject({ orderId: successorId });
      }
      expect(await f.productGrants()).toHaveLength(1);
      await verifyAccess(true);
      expect(await ecommerce.order.findById({ id: successorId })).toMatchObject(
        {
          status: "delivering",
          subscriptionSourceOrderId: source.id,
          subscriptionPeriodInvoiceId: expect.any(String),
        },
      );
      expect(
        await billing.walletsToCurrencies.total(payer.id, f.money.id),
      ).toBe("110");
      expect(
        await billing.walletsToCurrencies.total(recipient.id, f.money.id),
      ).toBe("200");
      expect(
        (await billing.transaction.listWalletOperations([payer.id])).items,
      ).toHaveLength(2);

      const successor = { subjectId: f.buyer.id, orderId: successorId };
      const following = await f.subject.ecommerceModuleOrderRenewal(successor);
      expect(following.orderId).toBeDefined();
      await expect(
        f.subject.ecommerceModuleOrderCancelSubscriptionRenewal({
          ...successor,
          subjectId: f.stranger.id,
        }),
      ).rejects.toThrow("unavailable to the subject");
      await expect(
        f.subject.ecommerceModuleOrderCancelSubscriptionRenewal(successor),
      ).resolves.toEqual({ orderId: successorId });
      expect(await f.productGrants()).toHaveLength(1);
      await verifyAccess(true);
      expect(
        await ecommerce.order.findById({ id: following.orderId! }),
      ).toMatchObject({ status: "canceled" });
      expect(await ecommerce.order.findById({ id: successorId })).toMatchObject(
        { status: "requested_cancelation" },
      );
      await expect(
        f.subject.ecommerceModuleOrderRenewal(successor),
      ).resolves.toEqual({});
      expect(
        (await billing.transaction.listWalletOperations([payer.id])).items,
      ).toHaveLength(2);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
  expect(fixtureIds).toBeDefined();
  const { currencyId, originalOrderId, walletId } = fixtureIds!;
  expect(
    await db
      .select({ id: BillingWallet.id })
      .from(BillingWallet)
      .where(eq(BillingWallet.id, walletId)),
  ).toEqual([]);
  expect(
    await db
      .select({ id: Order.id })
      .from(Order)
      .where(eq(Order.id, originalOrderId)),
  ).toEqual([]);
  expect(
    await db
      .select({ id: Denominations.id })
      .from(Denominations)
      .where(eq(Denominations.currencyId, currencyId)),
  ).toEqual([]);
});

it("recovers a committed unsent reservation through fresh services and sends concurrent retries only once", async () => {
  const f = await fixture();
  const saved = await committedPreparedCheckout(f);
  await f.order.module.product.module.attribute.update({
    id: f.price.id,
    data: { number: "999" },
  });
  const adapter = jest
    .spyOn(f.intents, "stripe")
    .mockImplementation(async (props: any) => {
      expect(props).toMatchObject({
        entity: { id: saved.intent.id, amount: 100 },
        email: "original@example.test",
      });
      const invoice = await f.invoices.create({
        data: {
          amount: props.entity.amount,
          provider: "stripe",
          status: "open",
          paymentUrl: "https://fixture.test/original-allocation",
        },
      });
      await f.order.modules.billing.paymentIntentsToInvoices.create({
        data: { paymentIntentId: props.entity.id, invoiceId: invoice.id },
      });
      return invoice;
    });
  jest.spyOn(f.intents, "isProviderAllowed").mockReturnValue(true);
  installProviderRoutes(f);
  const first = await freshCheckout();
  const second = await freshCheckout();
  const altered = {
    ...saved.input,
    provider: "paykeeper",
    email: "changed@example.test",
    comment: "Changed terms",
    billingModule: { currency: { id: randomUUID() } },
  };
  const concurrent = await Promise.allSettled([
    first.execute(altered),
    second.execute(altered),
  ]);
  expect(concurrent.some((result) => result.status === "fulfilled")).toBe(true);
  for (const result of concurrent) {
    if (result.status === "rejected") {
      expect(String(result.reason)).toMatch(/in progress|unknown/);
    }
  }
  expect(adapter).toHaveBeenCalledTimes(1);
  const retry = await (await freshCheckout()).execute(altered);
  expect(retry.billingModule.invoices).toHaveLength(1);
  expect(retry.billingModule.invoices[0]).toMatchObject({
    amount: 100,
    status: "open",
    provider: "stripe",
    paymentUrl: "https://fixture.test/original-allocation",
  });
  expect(
    await f.order.ordersToBillingModulePaymentIntents.findSelection(
      where("orderId", saved.cart.id),
    ),
  ).toEqual(saved.allocations);
  const recovered = await f.intents.findById({ id: saved.intent.id });
  expect(recovered.checkoutDispatchState).toBe("exposed");
  expect(recovered.checkoutMetadata).toEqual(saved.intent.checkoutMetadata);
  expect((await f.order.findById({ id: saved.cart.id })).comment).toBe(
    "Original buyer terms",
  );
  await f.intents.settlePayment({
    invoiceId: retry.billingModule.invoices[0].id,
    provider: "stripe",
    amount: 100,
  });
  expect((await f.intents.findById({ id: saved.intent.id })).status).toBe(
    "succeeded",
  );
});

it("preserves an unknown provider outcome after dispatch started instead of inferring unsent from a missing invoice", async () => {
  const f = await fixture();
  const saved = await committedPreparedCheckout(f);
  expect(
    await f.intents.claimCheckoutDispatch({
      id: saved.intent.id,
      provider: "stripe",
    }),
  ).toBeTruthy();
  const provider = jest.spyOn(api, "ecommerceModuleOrderPaymentProvider");
  await expect((await freshCheckout()).execute(saved.input)).rejects.toThrow(
    "provider outcome is unknown",
  );
  expect(provider).not.toHaveBeenCalled();
  expect(
    await f.order.ordersToBillingModulePaymentIntents.findSelection(
      where("orderId", saved.cart.id),
    ),
  ).toEqual(saved.allocations);
  expect(
    (await f.intents.findById({ id: saved.intent.id })).checkoutDispatchState,
  ).toBe("dispatching");
});

it("rejects buyer-written dispatch state and recovery metadata through generic PaymentIntent writes", async () => {
  const f = await fixture();
  const saved = await committedPreparedCheckout(f);
  await expect(
    f.intents.create({
      data: {
        checkoutDispatchState: "prepared",
        checkoutMetadata: { email: "forged@example.test" },
      },
    }),
  ).rejects.toThrow("server managed");
  await expect(
    f.intents.update({
      id: saved.intent.id,
      data: {
        checkoutProvider: "dummy",
        checkoutMetadata: { email: "forged@example.test" },
      },
    }),
  ).rejects.toThrow("server managed");
  await expect(
    f.intents.findOrCreate({
      data: {
        checkoutDispatchState: "prepared",
        checkoutMetadata: { invalid: true },
      },
    }),
  ).rejects.toThrow("server managed");
  await expect(
    f.intents.update({ id: saved.intent.id, data: { amount: 101 } }),
  ).rejects.toThrow("amount is immutable");
  expect(
    (await f.intents.findById({ id: saved.intent.id })).checkoutMetadata,
  ).toEqual(saved.intent.checkoutMetadata);
});

it("requires the buyer to select the store in an older cart before checkout can reserve stock", async () => {
  const f = await fixture();
  const cart = await f.createCart();
  const [line] = (await f.graph(cart.id)).products;
  await f.lines.updateSelection({
    id: line.id,
    data: {
      offerId: null,
      quoteVersion: null,
      quoteExpiresAt: null,
    },
  });
  const input = {
    id: f.buyer.id,
    email: "buyer@example.test",
    provider: "dummy",
    ecommerceModule: { orders: [{ id: cart.id }] },
  };
  await expect(f.subject.ecommerceOrderCheckout(input)).rejects.toThrow(
    "Select and save a store offer",
  );
  expect((await f.graph(cart.id)).products[0].offerId).toBeNull();
  await f.subject.ecommerceModuleOrderSelection({
    subjectId: f.buyer.id,
    orderId: cart.id,
    data: {
      action: "save",
      lineId: line.id,
      selections: [
        {
          offerId: line.offerId!,
          currencyId: f.money.id,
          quantity: line.quantity,
        },
      ],
      expectedSelectionUpdatedAt: new Date(
        line.selectionUpdatedAt,
      ).toISOString(),
    },
  });
  const prepared = await f.graph(cart.id);
  expect(prepared.products[0].offerId).toBe(line.offerId);
  expect(prepared.entity).toMatchObject({ type: "cart", status: "new" });
  expect(
    await f.order.ordersToBillingModulePaymentIntents.findSelection(
      where("orderId", cart.id),
    ),
  ).toHaveLength(0);
  jest
    .spyOn(broadcastModuleChannelApi, "pushMessage")
    .mockResolvedValue({} as any);
  jest
    .spyOn(api, "ecommerceModuleOrderPaymentProvider")
    .mockImplementation(async ({ id, data }: any) => {
      const intent = await f.intents.findById({ id });
      const invoice = await f.invoices.create({
        data: {
          amount: intent.amount,
          provider: "dummy",
          status: "open",
          paymentUrl: "https://fixture.test/pay",
        },
      });
      await f.order.modules.billing.paymentIntentsToInvoices.create({
        data: { paymentIntentId: id, invoiceId: invoice.id },
      });
      await f.order.modules.billing.paymentIntentsToCurrencies.create({
        data: { paymentIntentId: id, currencyId: data.currencyId },
      });
      return invoice;
    });
  await f.subject.ecommerceOrderCheckout(input);
  const holds = await f.order.ordersToBillingModulePaymentIntents.findSelection(
    where("orderId", cart.id),
  );
  expect(holds).toHaveLength(1);
  expect(holds[0]).toMatchObject({
    offerId: line.offerId,
    reservationStatus: "held",
    reservationQuantity: 1,
  });
  expect(holds[0].purchaseSnapshot.amount).toBe("100.00");
});

it.each(["ambiguous", "multiple-products", "sold-out", "delivery-required"])(
  "does not bill an unresolved legacy cart: %s",
  async (state) => {
    const f = await fixture();
    const cart = await f.createCart();
    const [line] = (await f.graph(cart.id)).products;
    await f.lines.updateSelection({
      id: line.id,
      data: {
        offerId: null,
        quoteVersion: null,
        quoteExpiresAt: null,
      },
    });
    if (state === "ambiguous") {
      await f.offers.create({
        data: {
          productId: f.item.id,
          storeId: f.store.id,
          sku: `second-${randomUUID()}`,
        },
      });
    } else if (state === "multiple-products") {
      await f.lines.createSelection({
        data: { orderId: cart.id, productId: f.item.id, quantity: 1 },
      });
    } else if (state === "sold-out") {
      await db
        .insert(AttributeKeyTable)
        .values({ slug: "stock_quantity", field: "number" })
        .onConflictDoNothing();
      const [key] = await db
        .select()
        .from(AttributeKeyTable)
        .where(eq(AttributeKeyTable.slug, "stock_quantity"));
      const stock = await f.order.module.product.module.attribute.create({
        data: { number: "0" },
      });
      await f.attributeKey.module.attributeKeysToAttributes.create({
        data: { attributeKeyId: key.id, attributeId: stock.id },
      });
      await f.offerAttributes.create({
        data: { storesToProductsId: line.offerId, attributeId: stock.id },
      });
    } else {
      const offer = await f.offers.findById({ id: line.offerId });
      await f.offers.update({
        id: offer.id,
        data: { ...offer, settings: { requiredDelivery: true } },
      });
    }
    await expect(
      f.subject.ecommerceOrderCheckout({
        id: f.buyer.id,
        email: "buyer@example.test",
        provider: "dummy",
        ecommerceModule: { orders: [{ id: cart.id }] },
      }),
    ).rejects.toThrow("Conflict error");
    expect(
      await f.order.ordersToBillingModulePaymentIntents.findSelection(
        where("orderId", cart.id),
      ),
    ).toHaveLength(0);
    expect((await f.graph(cart.id)).entity).toMatchObject({
      type: "cart",
      status: "new",
    });
  },
);

it("reopens a durable historical invoice without guessing a legacy line offer or repricing its archived catalog", async () => {
  const f = await fixture();
  const cart = await f.createCart();
  const payment = await f.attachPayment(cart.id);
  await f.invoices.update({
    id: payment.invoice.id,
    data: { ...payment.invoice, paymentUrl: "https://fixture.test/existing" },
  });
  const [line] = (await f.graph(cart.id)).products;
  await f.lines.updateSelection({ id: line.id, data: { offerId: null } });
  const offer = await f.offers.findById({ id: line.offerId });
  await f.offers.update({
    id: offer.id,
    data: { ...offer, variant: "hidden" },
  });
  jest
    .spyOn(broadcastModuleChannelApi, "pushMessage")
    .mockResolvedValue({} as any);
  const result = await f.subject.ecommerceOrderCheckout({
    id: f.buyer.id,
    email: "buyer@example.test",
    provider: "dummy",
    ecommerceModule: { orders: [{ id: cart.id }] },
  });
  expect(result.billingModule.invoices.map((invoice) => invoice.id)).toEqual([
    payment.invoice.id,
  ]);
  expect(
    await f.order.ordersToBillingModulePaymentIntents.findSelection(
      where("orderId", cart.id),
    ),
  ).toHaveLength(1);
});

it.each(["processing", "failed"])(
  "does not grant a Role for a %s payment",
  async (paymentStatus) => {
    const f = await fixture();
    const cart = await f.createCart();
    await f.attachPayment(
      cart.id,
      paymentStatus,
      paymentStatus === "failed" ? "failed" : "open",
    );
    await f.check(cart.id);
    await f.proceed.execute({ subjectId: f.buyer.id });
    expect(await f.productGrants()).toHaveLength(0);
    expect(await f.productGrants(f.stranger.id)).toHaveLength(0);
    const current = await f.order.findById({ id: cart.id });
    expect(current.status).toBe(
      paymentStatus === "failed" ? "canceled" : "paying",
    );
  },
);

it("resumes a shared legacy invoice only when checkout includes every billed order", async () => {
  const f = await fixture();
  const observe = jest
    .spyOn(broadcastModuleChannelApi, "pushMessage")
    .mockResolvedValue(undefined);
  const first = await f.createCart();
  await f.order.update({
    id: first.id,
    data: { type: "history", status: "paying" },
  });
  const second = await f.createCart((await f.createAlternativeProduct()).id);
  await f.order.update({ id: first.id, data: { type: "cart", status: "new" } });

  const intent = await f.intents.create({
    data: { amount: 200, status: "processing", type: "one_off" },
  });
  const invoice = await f.invoices.create({
    data: {
      amount: 200,
      status: "open",
      provider: "dummy",
      paymentUrl: "https://pay.test/grouped",
    },
  });
  await f.order.modules.billing.paymentIntentsToInvoices.create({
    data: { paymentIntentId: intent.id, invoiceId: invoice.id },
  });
  for (const order of [first, second]) {
    await f.order.ordersToBillingModulePaymentIntents.create({
      data: { orderId: order.id, billingModulePaymentIntentId: intent.id },
    });
  }

  const comment = "Please call before arrival.\nUse the side entrance.";
  const checkout = (orderIds: string[]) =>
    f.subject.ecommerceOrderCheckout({
      id: f.buyer.id,
      provider: "dummy",
      comment,
      email: "buyer@example.test",
      ecommerceModule: { orders: orderIds.map((id) => ({ id })) },
    });
  await expect(checkout([first.id])).rejects.toThrow("unresolved payment");
  expect(observe).not.toHaveBeenCalled();
  expect((await f.cartsFor()).map((order) => order.id).sort()).toEqual(
    [first.id, second.id].sort(),
  );
  const result = await checkout([first.id, second.id]);
  expect(result.billingModule.invoices.map((entry) => entry.id)).toEqual([
    invoice.id,
  ]);
  expect(await f.cartsFor()).toHaveLength(0);
  for (const id of [first.id, second.id]) {
    expect((await f.order.findById({ id })).comment).toBe(comment);
  }
});

it("returns only the buyer's own charge when a historical invoice covers two subjects", async () => {
  const f = await fixture();
  const mine = await f.createCart();
  const other = await f.createCart(f.item.id, f.stranger.id);
  const { intent, invoice } = await f.attachPayment(
    mine.id,
    "succeeded",
    "paid",
  );
  await f.order.ordersToBillingModulePaymentIntents.create({
    data: { orderId: other.id, billingModulePaymentIntentId: intent.id },
  });
  await f.invoices.update({ id: invoice.id, data: { amount: 200 } });
  const [entry] = await f.subject.ecommerceModuleOrderPurchaseDetails({
    subjectId: f.buyer.id,
    orders: [await f.order.findById({ id: mine.id })],
  });
  expect(entry.purchaseDetails.invoiceShares).toEqual([]);
  expect(entry.purchaseDetails.totals.map((row) => Number(row.total))).toEqual([
    100,
  ]);
  expect(entry.purchaseDetails.paymentUrl).toBeUndefined();
});

it("keeps an existing one-off Role when an unpaid purchase is canceled", async () => {
  const f = await fixture();
  const membership = await f.services.grants.create({
    data: { subjectId: f.buyer.id, roleId: f.role.id },
  });
  const cart = await f.createCart();
  await f.attachPayment(cart.id, "failed", "failed");
  await f.check(cart.id);
  await f.proceed.execute({ subjectId: f.buyer.id });
  expect((await f.order.findById({ id: cart.id })).status).toBe("canceled");
  expect((await f.productGrants()).map((grant: any) => grant.id)).toEqual([
    membership.id,
  ]);
});

it.each(["one_off", "subscription"])(
  "fulfills a repeated %s purchase once for its buyer while preserving the failed attempt",
  async (type) => {
    const f = await fixture(type);
    const original = await f.createCart();
    const failed = await f.attachPayment(original.id, "failed", "failed");
    await f.check(original.id);
    const source = await f.order.findById({ id: original.id });
    const sourceLines = await f.lines.findSelection(
      where("orderId", original.id),
    );
    const sourceIntent = await f.intents.findById({ id: failed.intent.id });
    const sourceInvoice = await f.invoices.findById({ id: failed.invoice.id });
    expect(await f.productGrants()).toHaveLength(0);
    const repeated = await f.subject.ecommerceModuleOrderRepeat({
      subjectId: f.buyer.id,
      orderId: original.id,
    });
    expect(repeated.orderIds).toHaveLength(1);
    const [orderId] = repeated.orderIds;
    expect(orderId).not.toBe(original.id);
    expect(await f.order.findById({ id: original.id })).toEqual(source);
    expect(await f.lines.findSelection(where("orderId", original.id))).toEqual(
      sourceLines,
    );
    expect(await f.intents.findById({ id: failed.intent.id })).toEqual(
      sourceIntent,
    );
    expect(await f.invoices.findById({ id: failed.invoice.id })).toEqual(
      sourceInvoice,
    );
    const next = await f.attachPayment(orderId);
    await f.check(orderId);
    await f.proceed.execute({ subjectId: f.buyer.id });
    expect(await f.productGrants()).toHaveLength(0);
    await f.settle(next.invoice.id);
    await f.check(orderId);
    const paid = await f.order.findById({ id: orderId });
    const delivery = {
      order: paid,
      extendedOrder: await f.order.findByIdExtended({ id: orderId }),
      subjectToEcommerceModuleOrder: {
        subjectId: f.buyer.id,
        ecommerceModuleOrderId: orderId,
      },
    };
    await Promise.all(
      Array.from({ length: 4 }, () => f.proceed.fromPaidStatus(delivery)),
    );
    await f.proceed.execute({ subjectId: f.buyer.id });
    await f.settle(next.invoice.id);
    await f.check(orderId);
    await f.proceed.execute({ subjectId: f.buyer.id });
    const grants = await f.productGrants();
    expect(grants).toHaveLength(1);
    expect(grants[0]).toMatchObject({
      subjectId: f.buyer.id,
      roleId: f.role.id,
    });
    expect(await f.productGrants(f.stranger.id)).toHaveLength(0);
    expect((await f.order.findById({ id: original.id })).status).toBe(
      "canceled",
    );
    expect((await f.order.findById({ id: orderId })).status).toBe(
      type === "subscription" ? "delivering" : "approving",
    );
  },
);

it("retries the same purchase after a checkout observer failure", async () => {
  const f = await fixture();
  const cart = await f.createCart();
  const registrations: unknown[] = [];
  jest
    .spyOn(broadcastModuleChannelApi, "pushMessage")
    .mockRejectedValueOnce(new Error("checkout-observer-failed"))
    .mockImplementation(async ({ data }) => {
      registrations.push({
        slug: data.slug,
        payload: JSON.parse(data.payload),
      });
      return {} as any;
    });
  const input = {
    id: f.buyer.id,
    provider: "stripe",
    email: "buyer@example.test",
    ecommerceModule: { orders: [{ id: cart.id }] },
  };
  jest.spyOn(f.intents, "isProviderAllowed").mockReturnValue(true);
  installProviderRoutes(f);
  const adapter = jest
    .spyOn(f.intents, "stripe")
    .mockImplementation(async ({ entity }: any) => {
      const invoice = await f.invoices.create({
        data: {
          amount: entity.amount,
          provider: "stripe",
          status: "open",
          paymentUrl: "https://fixture.test/observed-checkout",
        },
      });
      await f.order.modules.billing.paymentIntentsToInvoices.create({
        data: { paymentIntentId: entity.id, invoiceId: invoice.id },
      });
      return invoice;
    });

  await expect(f.subject.ecommerceOrderCheckout(input)).rejects.toThrow(
    "checkout-observer-failed",
  );
  expect(adapter).not.toHaveBeenCalled();
  const reservations =
    await f.order.ordersToBillingModulePaymentIntents.findSelection(
      where("orderId", cart.id),
    );
  expect(reservations).toHaveLength(1);
  expect(reservations[0].reservationStatus).toBe("held");
  const intentId = reservations[0].billingModulePaymentIntentId;
  expect(await f.intents.findById({ id: intentId })).toMatchObject({
    checkoutDispatchState: "prepared",
    status: "requires_payment_method",
  });

  const result = await (await freshCheckout()).execute(input);
  expect(result.billingModule.invoices).toHaveLength(1);
  const [invoice] = result.billingModule.invoices;
  expect(invoice).toMatchObject({
    paymentUrl: "https://fixture.test/observed-checkout",
  });
  const orderPath = `/api/ecommerce/orders/${cart.id}`;
  const orderCheck = expect.objectContaining({
    type: "request",
    method: "POST",
    url: expect.stringMatching(new RegExp(`${orderPath}/check$`)),
    postSignature: expect.any(String),
  });
  const subjectCheck = expect.objectContaining({
    type: "request",
    method: "POST",
    url: expect.stringMatching(
      new RegExp(`/api/rbac/subjects/${f.buyer.id}/check$`),
    ),
    postSignature: expect.any(String),
  });
  expect(registrations).toEqual(
    expect.arrayContaining([
      {
        slug: "observer",
        payload: expect.objectContaining({
          trigger: {
            type: "request",
            method: "POST",
            url: expect.stringMatching(
              /\/api\/rbac\/subjects\/ecommerce-module\/orders\/payment-intents\/stripe\/webhook$/,
            ),
          },
          pipe: [orderCheck, subjectCheck],
        }),
      },
      {
        slug: "observer",
        payload: expect.objectContaining({
          trigger: {
            type: "request",
            method: "PATCH",
            url: expect.stringMatching(new RegExp(`${orderPath}$`)),
          },
          pipe: [subjectCheck],
        }),
      },
      {
        slug: "observer",
        payload: expect.objectContaining({
          trigger: {
            type: "request",
            method: "POST",
            url: expect.stringMatching(new RegExp(`${orderPath}/check$`)),
          },
          pipe: [subjectCheck],
        }),
      },
    ]),
  );
  expect(adapter).toHaveBeenCalledTimes(1);
  expect(
    await f.order.modules.billing.paymentIntentsToInvoices.find(
      where("paymentIntentId", intentId),
    ),
  ).toEqual([expect.objectContaining({ invoiceId: invoice.id })]);
  expect(
    await f.order.ordersToBillingModulePaymentIntents.findSelection(
      where("orderId", cart.id),
    ),
  ).toEqual(reservations);
});

it("releases a prepared checkout reservation when the unsent payment expires", async () => {
  const f = await fixture();
  const saved = await committedPreparedCheckout(f);
  const expired = await f.order.paymentIntent.failUninitializedPaymentIntent(
    saved.intent.id,
    new Date(Date.now() + 1_000),
  );
  expect(expired).toMatchObject({ status: "failed" });
  const [reservation] =
    await f.order.ordersToBillingModulePaymentIntents.findSelection(
      where("orderId", saved.cart.id),
    );
  expect(reservation.reservationStatus).toBe("released");
});

it("rolls back local payment preparation and leaves the original cart editable", async () => {
  const f = await fixture();
  const cart = await f.createCart();
  const original = await f.graph(cart.id);
  const relations =
    f.subject.modules.ecommerce.order.ordersToBillingModulePaymentIntents;
  const create = relations.create.bind(relations);
  let intentId: string | undefined;
  jest.spyOn(relations, "create").mockImplementationOnce(async (props) => {
    const link = await create(props);
    intentId = link.billingModulePaymentIntentId;
    throw new Error("local-preparation-failed");
  });
  await expect(
    f.subject.ecommerceOrderCheckout({
      id: f.buyer.id,
      provider: "stripe",
      email: "buyer@example.test",
      ecommerceModule: { orders: [{ id: cart.id }] },
    }),
  ).rejects.toThrow("local-preparation-failed");
  expect(await f.graph(cart.id)).toEqual(original);
  expect(await relations.find(where("orderId", cart.id))).toEqual([]);
  expect(intentId).toBeTruthy();
  expect(await f.intents.findById({ id: intentId! })).toBeUndefined();
  expect(globalThis.fetch).not.toHaveBeenCalled();
});

it.each(["repeat", "add"])(
  "serializes a concurrent %s behind failed local preparation and preserves the later empty cart",
  async (mutation) => {
    const f = await fixture();
    const source = await f.createCart();
    await f.attachPayment(source.id, "failed", "failed");
    await f.check(source.id);
    const cart = await f.createCart();
    const original = await f.graph(cart.id);
    let announcePreparation!: () => void;
    const preparationEntered = new Promise<void>((resolve) => {
      announcePreparation = resolve;
    });
    let releasePreparation!: () => void;
    const preparationRelease = new Promise<void>((resolve) => {
      releasePreparation = resolve;
    });
    const relations =
      f.subject.modules.ecommerce.order.ordersToBillingModulePaymentIntents;
    const create = relations.create.bind(relations);
    jest.spyOn(relations, "create").mockImplementationOnce(async (props) => {
      await create(props);
      announcePreparation();
      await preparationRelease;
      throw new Error("local-preparation-failed");
    });
    const checkout = f.subject
      .ecommerceOrderCheckout({
        id: f.buyer.id,
        provider: "stripe",
        email: "buyer@example.test",
        ecommerceModule: { orders: [{ id: cart.id }] },
      })
      .catch((error) => error);
    await preparationEntered;
    let mutationComplete = false;
    const laterMutation = (
      mutation === "repeat"
        ? f.subject.ecommerceModuleOrderRepeat({
            subjectId: f.buyer.id,
            orderId: source.id,
          })
        : f.subject.ecommerceModuleOrderCreate({
            subjectId: f.buyer.id,
            productId: original.products[0].productId,
            storeId: original.stores[0].storeId,
            billingModuleCurrencyId:
              original.currencies[0].billingModuleCurrencyId,
            quantity: 1,
          })
    ).then(
      (result) => {
        mutationComplete = true;
        return result;
      },
      (error) => {
        mutationComplete = true;
        return error;
      },
    );
    // A separate request still sees the committed cart while preparation holds its lock.
    expect(await f.graph(cart.id)).toEqual(original);
    expect(mutationComplete).toBe(false);
    releasePreparation();
    expect(await checkout).toEqual(new Error("local-preparation-failed"));
    const result = await laterMutation;
    if (mutation === "repeat") {
      expect(result.orderIds).toHaveLength(1);
      expect(await f.order.findById({ id: cart.id })).toBeUndefined();
    } else {
      expect(result).toEqual(
        new Error("Conflict error. Product is already in the cart"),
      );
      expect(await f.graph(cart.id)).toEqual(original);
    }
    const carts = await f.cartsFor();
    expect(carts).toHaveLength(1);
    await f.subject.ecommerceModuleOrderMutateCart({
      subjectId: f.buyer.id,
      orderId: carts[0].id,
    });
    expect(await f.cartsFor()).toEqual([]);
    expect(await f.order.findById({ id: cart.id })).toBeUndefined();
  },
);

it("rejects repeat after Billing confirms payment before the Order check runs", async () => {
  const f = await fixture();
  const original = await f.createCart();
  const pending = await f.attachPayment(original.id);
  await f.settle(pending.invoice.id);
  expect((await f.order.findById({ id: original.id })).status).toBe("paying");
  await expect(
    f.subject.ecommerceModuleOrderRepeat({
      subjectId: f.buyer.id,
      orderId: original.id,
    }),
  ).rejects.toThrow("Only an unpaid history order can be repeated");
  expect(await f.productGrants()).toHaveLength(0);
  await f.check(original.id);
  await f.proceed.execute({ subjectId: f.buyer.id });
  expect(await f.productGrants()).toHaveLength(1);
});

it("preserves the successful one-off retry Role when late confirmation precedes failed-source cleanup", async () => {
  const f = await fixture();
  const source = await f.createCart();
  const failed = await f.attachPayment(source.id, "failed", "failed");
  await f.check(source.id);
  const repeated = await f.subject.ecommerceModuleOrderRepeat({
    subjectId: f.buyer.id,
    orderId: source.id,
  });
  const [orderId] = repeated.orderIds;
  const payment = await f.attachPayment(orderId);
  await f.settle(payment.invoice.id);
  await f.check(orderId);
  const paid = await f.order.findById({ id: orderId });
  await f.proceed.fromPaidStatus({
    order: paid,
    extendedOrder: await f.order.findByIdExtended({ id: orderId }),
    subjectToEcommerceModuleOrder: {
      subjectId: f.buyer.id,
      ecommerceModuleOrderId: orderId,
    },
  });
  const [grant] = await f.productGrants();
  expect(grant).toBeTruthy();
  await f.settle(failed.invoice.id);
  await f.check(source.id);
  await f.proceed.execute({ subjectId: f.buyer.id });
  expect((await f.order.findById({ id: source.id })).status).toBe("approving");
  expect((await f.productGrants()).map((row: any) => row.id)).toEqual([
    grant.id,
  ]);
  expect(await f.productGrants(f.stranger.id)).toHaveLength(0);
  await expect(
    f.subject.ecommerceModuleOrderRepeat({
      subjectId: f.buyer.id,
      orderId: source.id,
    }),
  ).rejects.toThrow("Only an unpaid history order can be repeated");
});

it.each([
  ["one_off", false],
  ["one_off", true],
  ["subscription", false],
  ["subscription", true],
])(
  "fulfills a late confirmed %s source once after cleanup=%s",
  async (type, cleanupBeforeConfirmation) => {
    const f = await fixture(type as string);
    const source = await f.createCart();
    const failed = await f.attachPayment(source.id, "failed", "failed");
    await f.check(source.id);
    if (cleanupBeforeConfirmation) {
      await f.proceed.execute({ subjectId: f.buyer.id });
    }
    const failedSource = await f.order.findById({ id: source.id });
    expect(failedSource.status).toBe(
      cleanupBeforeConfirmation ? "canceled" : "canceling",
    );
    expect(failedSource.paymentFailureCanceledAt).toBeTruthy();
    expect(await f.productGrants()).toHaveLength(0);
    await f.settle(failed.invoice.id);
    await Promise.all([
      f.check(source.id),
      f.proceed.execute({ subjectId: f.buyer.id }),
    ]);
    await f.check(source.id);
    await f.proceed.execute({ subjectId: f.buyer.id });
    const delivered = await f.order.findById({ id: source.id });
    expect(delivered.status).toBe(
      type === "subscription" ? "delivering" : "approving",
    );
    expect(delivered.paymentFailureCanceledAt).toBeNull();
    expect(await f.productGrants()).toHaveLength(1);
    expect(await f.productGrants(f.stranger.id)).toHaveLength(0);
    await f.settle(failed.invoice.id);
    await f.check(source.id);
    await f.proceed.execute({ subjectId: f.buyer.id });
    expect(await f.order.findById({ id: source.id })).toEqual(delivered);
    expect(await f.productGrants()).toHaveLength(1);
    if (type === "subscription") {
      expect(delivered.subscriptionPeriodInvoiceId).toBe(failed.invoice.id);
    }
  },
);

it.each(["canceling", "canceled"])(
  "leaves explicit and unmarked legacy %s orders canceled after late settlement",
  async (status) => {
    const f = await fixture("subscription");
    const source = await f.createCart();
    const failed = await f.attachPayment(source.id, "failed", "failed");
    await f.check(source.id);
    await f.order.update({ id: source.id, data: { status } });
    expect(
      (await f.order.findById({ id: source.id })).paymentFailureCanceledAt,
    ).toBeNull();
    await f.settle(failed.invoice.id);
    await f.check(source.id);
    await f.proceed.execute({ subjectId: f.buyer.id });
    expect((await f.order.findById({ id: source.id })).status).toBe("canceled");
    expect(await f.productGrants()).toHaveLength(0);
  },
);

it("preserves explicit cancellation when a stale late-payment check tries to publish paid", async () => {
  const f = await fixture();
  const source = await f.createCart();
  const failed = await f.attachPayment(source.id, "failed", "failed");
  await f.check(source.id);
  await f.proceed.execute({ subjectId: f.buyer.id });
  await f.settle(failed.invoice.id);
  const transition = f.order.completePaymentStatus.bind(f.order);
  jest
    .spyOn(f.order, "completePaymentStatus")
    .mockImplementationOnce(async (props: any) => {
      await f.order.update({ id: source.id, data: { status: "canceled" } });
      return transition(props);
    });
  const hook = jest.spyOn(PaymentCheck.prototype as any, "onPaymentSucceeded");
  const receipts = jest.spyOn(OrderUpdate.prototype, "onPaymentStatusUpdated");
  await f.check(source.id);
  await f.proceed.execute({ subjectId: f.buyer.id });
  expect((await f.order.findById({ id: source.id })).status).toBe("canceled");
  expect(await f.productGrants()).toHaveLength(0);
  expect(hook).not.toHaveBeenCalled();
  expect(receipts).not.toHaveBeenCalled();
});

it("finishes a failed receipt pass without repeating the committed payment hook", async () => {
  const f = await fixture("subscription");
  const source = await f.createCart();
  const payment = await f.attachPayment(source.id);
  await f.settle(payment.invoice.id);
  const [originalLine] = await f.lines.findSelection(
    where("orderId", source.id),
  );
  jest
    .spyOn(PaymentCheck.prototype as any, "onPaymentSucceeded")
    .mockImplementation(async ({ order }: any) => {
      await f.lines.createSelection({
        data: {
          orderId: order.id,
          productId: originalLine.productId,
          quantity: 1,
        },
      });
    });
  const hookEffects = async () =>
    (await f.lines.findSelection(where("orderId", source.id)))
      .filter((line: any) => line.id !== originalLine.id)
      .map((line: any) => line.id);
  jest
    .spyOn(OrderReceipts.prototype, "issue")
    .mockRejectedValueOnce(new Error("Renderer unavailable"));
  const interrupted = await f.http.request(
    `/api/ecommerce/orders/${source.id}/check`,
    { method: "POST" },
  );
  expect(interrupted.status).toBe(200);
  expect(await f.order.findById({ id: source.id })).toMatchObject({
    status: "paid",
  });
  const receipt = () =>
    db
      .select({ id: ChannelMessage.id, finished: ChannelMessage.finishedAt })
      .from(ChannelMessage)
      .where(eq(ChannelMessage.deliveryKey, `receipt:${source.id}`));
  const committedEffects = await hookEffects();
  expect(committedEffects).toHaveLength(1);
  const pendingReceipt = await receipt();
  expect(pendingReceipt).toEqual([{ id: expect.any(String), finished: null }]);
  await Promise.all(Array.from({ length: 4 }, () => f.check(source.id)));
  await f.check(source.id);
  expect(await receipt()).toEqual([
    { id: pendingReceipt[0].id, finished: expect.any(Date) },
  ]);
  expect(await hookEffects()).toEqual(committedEffects);
});

it("runs one successful project hook and receipt pass for simultaneous late-payment checks", async () => {
  const f = await fixture("subscription");
  const source = await f.createCart();
  const failed = await f.attachPayment(source.id, "failed", "failed");
  await f.check(source.id);
  await f.proceed.execute({ subjectId: f.buyer.id });
  await f.settle(failed.invoice.id);
  const [originalLine] = await f.lines.findSelection(
    where("orderId", source.id),
  );
  jest
    .spyOn(PaymentCheck.prototype as any, "onPaymentSucceeded")
    .mockImplementation(async ({ order }: any) => {
      await f.lines.createSelection({
        data: {
          orderId: order.id,
          productId: originalLine.productId,
          quantity: 1,
        },
      });
    });
  await Promise.all(Array.from({ length: 4 }, () => f.check(source.id)));
  expect(
    (await f.lines.findSelection(where("orderId", source.id))).filter(
      (line: any) => line.id !== originalLine.id,
    ),
  ).toEqual([expect.objectContaining({ productId: originalLine.productId })]);
  expect(
    await db
      .select({ id: ChannelMessage.id, finished: ChannelMessage.finishedAt })
      .from(ChannelMessage)
      .where(eq(ChannelMessage.deliveryKey, `receipt:${source.id}`)),
  ).toEqual([{ id: expect.any(String), finished: expect.any(Date) }]);
  await f.proceed.execute({ subjectId: f.buyer.id });
  expect(await f.productGrants()).toHaveLength(1);
});

it("allows the project hook to create an Order child through an independent database connection", async () => {
  const f = await fixture();
  const source = await f.createCart();
  const payment = await f.attachPayment(source.id);
  await f.settle(payment.invoice.id);
  const [line] = await f.lines.findSelection(where("orderId", source.id));
  const hook = jest.spyOn(PaymentCheck.prototype as any, "onPaymentSucceeded");
  hook.mockImplementationOnce(async () => {
    const context = consistencyContext.getStore() ?? {
      dependencies: new Map(),
      resources: new Set(),
      complete: true,
      isCovered: async () => false,
    };
    await consistencyContext.run({ ...context, database: undefined }, () =>
      f.lines.createSelection({
        data: { orderId: source.id, productId: line.productId, quantity: 1 },
      }),
    );
    await f.order.update({
      id: source.id,
      data: { comment: "Project payment hook finished" },
    });
  });
  await f.check(source.id);
  expect(await f.lines.findSelection(where("orderId", source.id))).toHaveLength(
    2,
  );
  expect(await f.order.findById({ id: source.id })).toMatchObject({
    status: "paid",
    comment: "Project payment hook finished",
  });
});

it("retains automatically canceled payment history during cleanup and rejects stale cleanup after recovery", async () => {
  const f = await fixture();
  const source = await f.createCart();
  const failed = await f.attachPayment(source.id, "failed", "failed");
  await f.check(source.id);
  await f.proceed.execute({ subjectId: f.buyer.id });
  const cleanup = {
    id: source.id,
    createdBefore: new Date(Date.now() + 10000),
  };
  await f.order.deleteCanceledWithoutPayment(cleanup);
  expect((await f.order.findById({ id: source.id })).status).toBe("canceled");
  await f.settle(failed.invoice.id);
  await f.check(source.id);
  await f.order.deleteCanceledWithoutPayment(cleanup);
  expect((await f.order.findById({ id: source.id })).status).toBe("paid");
  await f.proceed.execute({ subjectId: f.buyer.id });
  expect(await f.productGrants()).toHaveLength(1);
});

it("does not restore an unpaid subscription revoked before its late payment", async () => {
  const f = await fixture("subscription");
  const membership = await f.services.grants.create({
    data: { subjectId: f.buyer.id, roleId: f.role.id },
  });
  const source = await f.createCart();
  const failed = await f.attachPayment(source.id, "failed", "failed");
  await f.check(source.id);
  await f.proceed.execute({ subjectId: f.buyer.id });
  await f.services.grants.delete({ id: membership.id });
  expect(
    (await f.order.findById({ id: source.id })).subscriptionRevokedAt,
  ).toBeTruthy();
  await f.settle(failed.invoice.id);
  await f.check(source.id);
  await f.proceed.execute({ subjectId: f.buyer.id });
  expect((await f.order.findById({ id: source.id })).status).toBe("canceled");
  expect(await f.productGrants()).toHaveLength(0);
});

it("keeps opted-in digital purchase access through completion and honors explicit Role revocation", async () => {
  const rollback = new Error("rollback permanent purchase fixture");
  let orderId: string | undefined;
  await expect(
    withConsistencyTransaction(db, async () => {
      const f = await fixture();
      const verifyAccess = await privateArticleForProduct(f);
      const order = await f.createCart();
      orderId = order.id;
      const [mapping] = await f.services.productRoles.find(
        where("ecommerceModuleProductId", f.item.id),
      );
      await f.services.productRoles.update({
        id: mapping.id,
        data: { variant: "permanent" },
      });
      const payment = await f.attachPayment(order.id);
      await f.settle(payment.invoice.id);
      await f.check(order.id);
      await f.proceed.execute({ subjectId: f.buyer.id });
      const [grant] = await f.productGrants();
      expect(grant).toMatchObject({ roleId: f.role.id, variant: "permanent" });
      await verifyAccess(true);
      await f.order.update({ id: order.id, data: { status: "delivered" } });
      await expect(
        f.services.grants.deleteForOrderFulfillment({
          id: grant.id,
          subjectId: f.buyer.id,
          orderId: order.id,
        }),
      ).rejects.toThrow("fulfillment scope could not be verified");
      await f.proceed.execute({ subjectId: f.buyer.id });
      expect(await f.order.findById({ id: order.id })).toMatchObject({
        status: "completed",
      });
      expect(await f.productGrants()).toEqual([
        expect.objectContaining({ id: grant.id, variant: "permanent" }),
      ]);
      await verifyAccess(true);
      await f.services.grants.delete({ id: grant.id });
      await f.check(order.id);
      await f.proceed.execute({ subjectId: f.buyer.id });
      expect(await f.productGrants()).toEqual([]);
      await verifyAccess(false);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
  expect(orderId).toBeDefined();
  expect(
    await db.select({ id: Order.id }).from(Order).where(eq(Order.id, orderId!)),
  ).toEqual([]);
});

it.each([false, true])(
  "keeps the active plan through unpaid replacement and cancels only an exclusively owned paid plan, shared=%s",
  async (shared) => {
    const f = await fixture("subscription");
    const original = await f.createCart();
    const first = await f.attachPayment(original.id);
    await f.settle(first.invoice.id);
    await f.check(original.id);
    await f.proceed.execute({ subjectId: f.buyer.id });
    const active = await f.order.findById({ id: original.id });
    expect(active.status).toBe("delivering");
    if (shared) {
      await f.services.owners.create({
        data: { subjectId: f.stranger.id, ecommerceModuleOrderId: original.id },
      });
    }
    const alternative = await f.createAlternativeProduct();
    const attempted = await f.createCart(alternative.id);
    await f.attachPayment(attempted.id, "failed", "failed");
    await f.check(attempted.id);
    await f.proceed.execute({ subjectId: f.buyer.id });
    expect(await f.order.findById({ id: original.id })).toEqual(active);
    expect(await f.productGrants()).toHaveLength(1);
    const repeated = await f.subject.ecommerceModuleOrderRepeat({
      subjectId: f.buyer.id,
      orderId: attempted.id,
    });
    const [orderId] = repeated.orderIds;
    const replacement = await f.attachPayment(orderId);
    await f.check(orderId);
    await f.proceed.execute({ subjectId: f.buyer.id });
    expect(await f.order.findById({ id: original.id })).toEqual(active);
    await f.settle(replacement.invoice.id);
    await f.check(orderId);
    await f.proceed.execute({ subjectId: f.buyer.id });
    const canceledPlan = await f.order.findById({ id: original.id });
    expect(canceledPlan).toMatchObject({
      status: shared ? "delivering" : "requested_cancelation",
      subscriptionPeriodInvoiceId: active.subscriptionPeriodInvoiceId,
      subscriptionPeriodEndsAt: active.subscriptionPeriodEndsAt,
    });
    await f.proceed.execute({ subjectId: f.buyer.id });
    expect(await f.order.findById({ id: original.id })).toEqual(canceledPlan);
    expect((await f.order.findById({ id: orderId })).status).toBe("delivering");
    expect(await f.productGrants()).toHaveLength(1);
  },
);

it("removes the buyer's temporary role when one-off delivery completes", async () => {
  const f = await fixture();
  const cart = await f.createCart();
  const payment = await f.attachPayment(cart.id);
  await f.settle(payment.invoice.id);
  await f.check(cart.id);
  await f.proceed.execute({ subjectId: f.buyer.id });
  await expect(f.productGrants()).resolves.toMatchObject([
    { roleId: f.role.id },
  ]);
  await f.order.update({ id: cart.id, data: { status: "delivered" } });
  await f.proceed.execute({ subjectId: f.buyer.id });
  await expect(f.productGrants()).resolves.toEqual([]);
  await expect(f.order.findById({ id: cart.id })).resolves.toMatchObject({
    status: "completed",
  });
});

it("serializes simultaneous repeats into one complete cart and leaves the other Subject untouched", async () => {
  const f = await fixture();
  const source = await f.createCart();
  await f.attachPayment(source.id, "failed", "failed");
  await f.check(source.id);
  const foreignCart = await f.createCart(undefined, f.stranger.id);
  const foreignGraph = await f.graph(foreignCart.id);
  const sourceGraph = await f.graph(source.id);
  await expect(
    f.subject.ecommerceModuleOrderRepeat({
      subjectId: f.stranger.id,
      orderId: source.id,
    }),
  ).rejects.toThrow("Order does not belong to the current subject");
  const repeated = await Promise.all([
    f.subject.ecommerceModuleOrderRepeat({
      subjectId: f.buyer.id,
      orderId: source.id,
    }),
    f.subject.ecommerceModuleOrderRepeat({
      subjectId: f.buyer.id,
      orderId: source.id,
    }),
  ]);
  const carts = await f.cartsFor();
  expect(carts).toHaveLength(1);
  expect(repeated.some((result) => result.orderIds.includes(carts[0].id))).toBe(
    true,
  );
  const cartGraph = await f.graph(carts[0].id);
  expect(cartGraph.products).toHaveLength(1);
  expect(cartGraph.stores).toHaveLength(1);
  expect(cartGraph.currencies).toHaveLength(1);
  expect(cartGraph.owners).toHaveLength(1);
  expect(cartGraph.products[0]).toMatchObject({
    productId: sourceGraph.products[0].productId,
    quantity: sourceGraph.products[0].quantity,
  });
  expect(cartGraph.owners[0].subjectId).toBe(f.buyer.id);
  expect(await f.graph(source.id)).toEqual(sourceGraph);
  expect(await f.graph(foreignCart.id)).toEqual(foreignGraph);
});

it("restores the replaced cart and its lines when the last currency relation fails", async () => {
  const f = await fixture();
  const source = await f.createCart();
  await f.attachPayment(source.id, "failed", "failed");
  await f.check(source.id);
  const previous = await f.createCart();
  const [line] = await f.lines.findSelection(where("orderId", previous.id));
  await f.lines.updateSelection({ id: line.id, data: { quantity: 3 } });
  const foreignCart = await f.createCart(undefined, f.stranger.id);
  const previousGraph = await f.graph(previous.id);
  const sourceGraph = await f.graph(source.id);
  const foreignGraph = await f.graph(foreignCart.id);
  const failure = jest
    .spyOn(f.order.module.ordersToBillingModuleCurrencies, "create")
    .mockRejectedValueOnce(
      new Error("Injected final currency relation failure"),
    );
  await expect(
    f.subject.ecommerceModuleOrderRepeat({
      subjectId: f.buyer.id,
      orderId: source.id,
    }),
  ).rejects.toThrow("Injected final currency relation failure");
  failure.mockRestore();
  expect((await f.cartsFor()).map((cart: any) => cart.id)).toEqual([
    previous.id,
  ]);
  expect(await f.graph(previous.id)).toEqual(previousGraph);
  expect(await f.graph(source.id)).toEqual(sourceGraph);
  expect(await f.graph(foreignCart.id)).toEqual(foreignGraph);
});

it.each(["source-first", "retry-first"])(
  "keeps one renewable subscription after both invoices settle in %s order",
  async (sequence) => {
    const f = await fixture("subscription");
    const billing = f.order.modules.billing;
    const { id: walletId } = await billing.wallet.create({
      data: { currencyMode: "single", allowedCurrencyIds: [f.money.id] },
    });
    cleanup.push(() =>
      db.delete(BillingWallet).where(eq(BillingWallet.id, walletId)),
    );
    const owner = await f.subject.module.subjectsToBillingModuleWallets.create({
      data: { subjectId: f.buyer.id, billingModuleWalletId: walletId },
    });
    cleanup.push(() =>
      db.delete(WalletOwners).where(eq(WalletOwners.id, owner.id)),
    );
    await billing.walletsToCurrencies.applyDelta(walletId, f.money.id, "37");
    cleanup.push(() =>
      db.delete(WalletFunds).where(eq(WalletFunds.walletId, walletId)),
    );
    const source = await f.createCart();
    const originalPayment = await f.attachPayment(
      source.id,
      "failed",
      "failed",
    );
    await f.check(source.id);
    const repeated = await f.subject.ecommerceModuleOrderRepeat({
      subjectId: f.buyer.id,
      orderId: source.id,
    });
    const [retryId] = repeated.orderIds;
    const retryPayment = await f.attachPayment(retryId);
    const attempts = [
      { orderId: source.id, invoiceId: originalPayment.invoice.id },
      { orderId: retryId, invoiceId: retryPayment.invoice.id },
    ];
    if (sequence === "retry-first") {
      attempts.reverse();
    }
    for (const attempt of attempts) {
      await f.settle(attempt.invoiceId);
      await f.check(attempt.orderId);
      await f.proceed.execute({ subjectId: f.buyer.id });
    }
    for (const attempt of attempts) {
      await f.settle(attempt.invoiceId);
      await f.check(attempt.orderId);
      await f.proceed.execute({ subjectId: f.buyer.id });
    }
    const original = await f.order.findById({ id: source.id });
    const retry = await f.order.findById({ id: retryId });
    expect(original.status).toBe("requested_cancelation");
    expect(retry.status).toBe("delivering");
    expect(original.subscriptionPeriodInvoiceId).toBe(
      originalPayment.invoice.id,
    );
    expect(retry.subscriptionPeriodInvoiceId).toBe(retryPayment.invoice.id);
    expect(original.subscriptionRevokedAt).toBeNull();
    expect(retry.subscriptionRevokedAt).toBeNull();
    expect(await f.productGrants()).toHaveLength(1);
    expect(await billing.walletsToCurrencies.total(walletId, f.money.id)).toBe(
      "37",
    );
  },
);

async function accessToken(
  subjectId: string,
  type: "access" | "refresh" = "access",
) {
  return signJwt({ subjectId, type, lifetimeInSeconds: 600 }, RBAC_JWT_SECRET!);
}

it("keeps the account product and adds two guest carts on password sign-in", async () => {
  const f = await fixture();
  const accountProduct = await f.createAlternativeProduct();
  const pro = await f.createCart(accountProduct.id);
  const guestCart = await f.createCart(undefined, f.stranger.id);
  const [line] = (await f.graph(guestCart.id)).products;
  await f.subject.ecommerceModuleOrderMutateCart({
    subjectId: f.stranger.id,
    orderId: guestCart.id,
    lines: [{ id: line.id, quantity: 2 }],
  });
  const guestToken = await accessToken(f.stranger.id);
  const tokens = {
    jwt: await accessToken(f.buyer.id),
    refresh: await accessToken(f.buyer.id, "refresh"),
  };
  const authenticate = jest
    .spyOn(PasswordAuthentication.prototype, "execute")
    .mockResolvedValue(tokens);
  jest
    .spyOn(f.subject, "socialModuleProfileOwnershipEnsure")
    .mockResolvedValue(undefined as any);
  const handler = new PasswordLogin(f.subject);
  const http = new Hono().post("/login", (c, next) => handler.execute(c, next));
  const login = () => {
    const body = new FormData();
    body.set(
      "data",
      JSON.stringify({ login: "visitor@example.test", password: "fixture" }),
    );
    return http.request("/login", {
      method: "POST",
      body,
      headers: { Authorization: "Bearer " + guestToken },
    });
  };
  authenticate.mockRejectedValueOnce(
    new Error("Authentication error. Invalid credentials"),
  );
  expect((await login()).status).not.toBe(201);
  expect((await f.graph(guestCart.id)).owners[0].subjectId).toBe(f.stranger.id);
  expect((await login()).status).toBe(201);
  expect((await login()).status).toBe(201);
  expect(
    (await f.cartsFor()).map((cart: { id: string }) => cart.id).sort(),
  ).toEqual([guestCart.id, pro.id].sort());
  const transferred = await f.graph(guestCart.id);
  expect(transferred.owners).toHaveLength(1);
  expect(transferred.owners[0].subjectId).toBe(f.buyer.id);
  expect(transferred.products).toEqual([
    expect.objectContaining({ id: line.id, quantity: 2 }),
  ]);
  expect((await f.graph(pro.id)).products[0]).toMatchObject({
    productId: accountProduct.id,
    quantity: 1,
  });
  expect(await f.cartsFor(f.stranger.id)).toHaveLength(0);
});

it.each(["guest", "account", "tie"])(
  "keeps the latest quantity for duplicates (%s) across concurrent logins",
  async (latest) => {
    const f = await fixture();
    const account = await f.createCart();
    const guest = await f.createCart(undefined, f.stranger.id);
    const [accountLine] = (await f.graph(account.id)).products;
    const [guestLine] = (await f.graph(guest.id)).products;
    const earlier = new Date("2026-01-01T00:00:00Z");
    const later = new Date("2026-01-02T00:00:00Z");
    await f.lines.repository.updateFirstByField("id", guestLine.id, {
      quantity: 2,
      updatedAt: latest === "account" ? earlier : later,
      selectionUpdatedAt: latest === "account" ? earlier : later,
    });
    await f.lines.repository.updateFirstByField("id", accountLine.id, {
      quantity: 3,
      updatedAt: latest === "guest" ? earlier : later,
      selectionUpdatedAt: latest === "guest" ? earlier : later,
    });
    const props = {
      guestToken: await accessToken(f.stranger.id),
      subjectId: f.buyer.id,
    };
    await Promise.all([
      new MergeGuestCart(f.subject).execute(props),
      new MergeGuestCart(f.subject).execute(props),
    ]);
    const [cart] = await f.cartsFor();
    expect(await f.cartsFor()).toHaveLength(1);
    expect((await f.graph(cart.id)).products).toEqual([
      expect.objectContaining({ quantity: latest === "guest" ? 2 : 3 }),
    ]);
    expect(await f.cartsFor(f.stranger.id)).toHaveLength(0);
  },
);

it("leaves a guest's payment with its owner while transferring an independent open order", async () => {
  const f = await fixture();
  const history = await f.createCart(undefined, f.stranger.id);
  await f.attachPayment(history.id);
  const open = await f.createCart(undefined, f.stranger.id);
  await new MergeGuestCart(f.subject).execute({
    guestToken: await accessToken(f.stranger.id),
    subjectId: f.buyer.id,
  });
  expect((await f.graph(history.id)).owners[0].subjectId).toBe(f.stranger.id);
  expect((await f.graph(open.id)).owners[0].subjectId).toBe(f.buyer.id);
  expect(await f.productGrants()).toHaveLength(0);
});

it("keeps a direct purchase request scoped to the guest when its cart changes owner", async () => {
  const f = await fixture();
  const input = {
    id: f.stranger.id,
    productId: f.item.id,
    data: {
      requestId: randomUUID(),
      provider: "dummy",
      email: "purchase@example.test",
      billingModuleCurrencyId: f.money.id,
    },
  };
  trackPurchase(input);
  jest.spyOn(f.intents, "isProviderAllowed").mockReturnValue(true);
  const checkout = jest
    .spyOn(f.subject, "ecommerceOrderCheckout")
    .mockRejectedValueOnce(new Error("Checkout interrupted"));
  await expect(f.subject.ecommerceProductCheckout(input)).rejects.toThrow(
    "Checkout interrupted",
  );
  const [cart] = await f.cartsFor(f.stranger.id);
  await new MergeGuestCart(f.subject).execute({
    guestToken: await accessToken(f.stranger.id),
    subjectId: f.buyer.id,
  });
  expect((await f.graph(cart.id)).owners).toEqual([
    expect.objectContaining({ subjectId: f.buyer.id }),
  ]);
  await expect(f.subject.ecommerceProductCheckout(input)).rejects.toThrow(
    "Permission error. Purchase attempt is unavailable",
  );
  await expect(
    f.subject.ecommerceProductCheckout({ ...input, id: f.buyer.id }),
  ).rejects.toThrow("Product is already in the cart");
  expect(checkout).toHaveBeenCalledTimes(1);
  await f.subject.ecommerceModuleOrderMutateCart({
    subjectId: f.buyer.id,
    orderId: cart.id,
  });
  await expect(f.subject.ecommerceProductCheckout(input)).rejects.toThrow(
    "Purchase attempt was canceled",
  );
  expect(await f.cartsFor()).toHaveLength(0);
});

it("preserves a cart with a payment attempt and ignores sessions that do not prove an anonymous visitor", async () => {
  const f = await fixture();
  const cart = await f.createCart(undefined, f.stranger.id);
  const merge = new MergeGuestCart(f.subject);
  const valid = await accessToken(f.stranger.id);
  const props = { subjectId: f.buyer.id, guestToken: valid };
  await merge.execute({
    ...props,
    guestToken: await accessToken(f.stranger.id, "refresh"),
  });
  await merge.execute({ ...props, guestToken: "invalid" });
  const identities = jest
    .spyOn(f.subject.module.subjectsToIdentities, "find")
    .mockResolvedValueOnce([{ subjectId: f.stranger.id }] as any);
  await merge.execute(props);
  identities.mockRestore();
  expect((await f.graph(cart.id)).owners[0].subjectId).toBe(f.stranger.id);
  await f.attachPayment(cart.id);
  await f.order.update({ id: cart.id, data: { type: "cart", status: "new" } });
  await merge.execute(props);
  expect((await f.graph(cart.id)).owners[0].subjectId).toBe(f.stranger.id);
});

it("rolls back a duplicate removal when changing the owner fails and allows retry", async () => {
  const f = await fixture();
  const account = await f.createCart();
  const guest = await f.createCart(undefined, f.stranger.id);
  const [userLine] = (await f.graph(account.id)).products;
  await f.lines.repository.updateFirstByField("id", userLine.id, {
    updatedAt: new Date("2025-01-01"),
  });
  const merge = new MergeGuestCart(f.subject);
  const props = {
    subjectId: f.buyer.id,
    guestToken: await accessToken(f.stranger.id),
  };
  const update = jest
    .spyOn(f.subject.module.subjectsToEcommerceModuleOrders, "update")
    .mockRejectedValueOnce(new Error("fixture write failed"));
  await expect(merge.execute(props)).rejects.toThrow("fixture write failed");
  update.mockRestore();
  expect((await f.graph(account.id)).products).toHaveLength(1);
  expect((await f.graph(guest.id)).owners[0].subjectId).toBe(f.stranger.id);
  await merge.execute(props);
  expect((await f.graph(guest.id)).owners[0].subjectId).toBe(f.buyer.id);
});

it("keeps both selections when the account already started paying for the same product", async () => {
  const f = await fixture();
  const account = await f.createCart();
  const guest = await f.createCart(undefined, f.stranger.id);
  await f.attachPayment(account.id);
  await f.order.update({
    id: account.id,
    data: { type: "cart", status: "new" },
  });
  await new MergeGuestCart(f.subject).execute({
    subjectId: f.buyer.id,
    guestToken: await accessToken(f.stranger.id),
  });
  expect((await f.graph(account.id)).owners[0].subjectId).toBe(f.buyer.id);
  expect((await f.graph(guest.id)).owners[0].subjectId).toBe(f.stranger.id);
  expect((await f.graph(guest.id)).products).toHaveLength(1);
});

it("does not move a cart after the guest session has logged out", async () => {
  const f = await fixture();
  const cart = await f.createCart(undefined, f.stranger.id);
  const guestToken = await accessToken(f.stranger.id);
  await f.subject.repository.updateFirstByField("id", f.stranger.id, {
    tokensValidAfter: new Date(),
  });
  await new MergeGuestCart(f.subject).execute({
    subjectId: f.buyer.id,
    guestToken,
  });
  expect((await f.graph(cart.id)).owners[0].subjectId).toBe(f.stranger.id);
});

it("keeps the old receipt and blocks new orders when the purchased offer closes", async () => {
  const f = await fixture();
  const cart = await f.createCart();
  const payment = await f.attachPayment(cart.id);
  await f.settle(payment.invoice.id);
  const [line] = (await f.graph(cart.id)).products;
  const prices = await f.offerAttributes.find(
    where("storesToProductsId", line.offerId),
  );
  const price = await f.order.module.product.module.attribute.findById({
    id: prices[0].attributeId,
  });
  await f.order.module.product.module.attribute.update({
    id: price.id,
    data: { ...price, number: "200" },
  });
  const offer = await f.offers.findById({ id: line.offerId });
  await f.offers.update({
    id: offer.id,
    data: {
      ...offer,
      settings: { ...offer.settings, closedForNewOrders: true },
    },
  });
  await expect(
    f.subject.ecommerceModuleOrderCreate({
      subjectId: f.buyer.id,
      storeId: offer.storeId,
      productId: f.item.id,
      offerId: offer.id,
      billingModuleCurrencyId: f.money.id,
      quantity: 1,
    }),
  ).rejects.toThrow("offer");
  expect((await f.order.findByIdTotal({ id: cart.id })).totals[0].total).toBe(
    100,
  );
  expect(
    (await f.order.findByIdExtended({ id: cart.id }))
      .checkoutAttributesByCurrency.amount,
  ).toBe(100);
  const currentSlug = `renamed-${f.item.id}`;
  await f.order.module.product.update({
    id: f.item.id,
    data: { slug: currentSlug },
  });
  const history = await f.subject.ecommerceModuleOrderPurchaseDetails({
    subjectId: f.buyer.id,
    orders: [await f.order.findById({ id: cart.id })],
  });
  expect(history[0].purchaseDetails.totals[0].total).toBe(100);
  expect(history[0].purchaseDetails.primaryProductSlug).toBe(currentSlug);
  expect(history[0].purchaseDetails.charges?.[0].amount).toBe("100.00");
  expect(history[0].purchaseDetails.invoiceShares).toEqual([
    expect.objectContaining({
      invoiceId: payment.invoice.id,
      invoiceAmount: 100,
      status: "paid",
    }),
  ]);
  expect((await f.invoices.findById({ id: payment.invoice.id })).amount).toBe(
    100,
  );
});

it.each(["first", "each"] as const)(
  "keeps %s contractor fulfillment on its saved schedule through renewal reads, edits and payment",
  async (recurrence) => {
    const f = await fixture("subscription");
    await f.order.module.product.update({
      id: f.item.id,
      data: { kind: "physical" },
    });
    const contractor = await f.services.store.create({
      data: { slug: `renewal-contractor-${randomUUID()}` },
    });
    const delivery = await f.order.module.product.create({
      data: {
        slug: `renewal-receipt-${randomUUID()}`,
        type: "one_off",
        kind: "service",
      },
    });
    const attributes =
      await f.order.module.product.module.productsToAttributes.find(
        where("productId", f.item.id),
      );
    for (const link of attributes) {
      await f.order.module.product.module.productsToAttributes.create({
        data: { productId: delivery.id, attributeId: link.attributeId },
      });
    }
    const receipt = await f.offers.create({
      data: {
        productId: delivery.id,
        storeId: contractor.id,
        sku: `renewal-receipt-${randomUUID()}`,
        settings: { receiptMethod: "electronic" },
      },
    });
    await f.publish(delivery.id, receipt.id);
    await f.offerAttributes.create({
      data: { storesToProductsId: receipt.id, attributeId: f.price.id },
    });
    const [merchandise] = await f.offers.find(where("productId", f.item.id));
    await f.services.offerLinks.create({
      data: {
        sourceStoresToProductsId: merchandise.id,
        targetStoresToProductsId: receipt.id,
        variant: "delivery",
        recurrence,
      },
    });
    const source = await f.createCart();
    const originalPayment = await f.attachPayment(source.id);
    await f.settle(originalPayment.invoice.id);
    await f.check(source.id);
    await f.proceed.execute({ subjectId: f.buyer.id });
    const paid = await f.order.findById({ id: source.id });
    expect(paid.subscriptionPeriodInvoiceId).toBe(originalPayment.invoice.id);
    await new OrderLifecycleService(f.order.repository).writeSubscriptionPeriod(
      {
        id: source.id,
        before: paid,
        startsAt: new Date(Date.now() - 2 * 86400000),
        endsAt: new Date(Date.now() - 86400000),
        invoiceId: originalPayment.invoice.id,
        status: "expired",
      },
    );
    const next = await f.subject.ecommerceModuleOrderRepeat({
      subjectId: f.buyer.id,
      orderId: source.id,
      mode: "next-period",
    });
    const nextId = next.orderIds[0];
    cleanup.push(async () => {
      await purgeFixture(f.order.repository, nextId);
    });
    const created = await f.graph(nextId);
    expect(created.products.filter((line) => line.parentLineId)).toHaveLength(
      recurrence === "each" ? 1 : 0,
    );
    const firstRead = await f.subject.ecommerceModuleOrderCartDetails({
      subjectId: f.buyer.id,
      orderId: nextId,
    });
    expect(firstRead.unpriced).toEqual([]);
    expect(firstRead.totals[0].total).toBe(recurrence === "each" ? 200 : 100);
    expect(
      firstRead.offerQuotes![0].charges.filter(
        (charge) => charge.role === "delivery",
      ),
    ).toHaveLength(recurrence === "each" ? 1 : 0);
    const primary = created.products.find((line) => !line.parentLineId);
    await f.subject.ecommerceModuleOrderMutateCart({
      subjectId: f.buyer.id,
      orderId: nextId,
      lines: [{ id: primary.id, quantity: 2 }],
    });
    const edited = await f.subject.ecommerceModuleOrderCartDetails({
      subjectId: f.buyer.id,
      orderId: nextId,
    });
    expect(edited.unpriced).toEqual([]);
    const expectedAmount = recurrence === "each" ? 400 : 200;
    expect(edited.totals[0].total).toBe(expectedAmount);
    jest
      .spyOn(broadcastModuleChannelApi, "pushMessage")
      .mockResolvedValue({} as any);
    jest
      .spyOn(api, "ecommerceModuleOrderPaymentProvider")
      .mockImplementation(async ({ id, data }: any) => {
        const intent = await f.intents.findById({ id });
        const invoice = await f.invoices.create({
          data: {
            amount: intent.amount,
            provider: "dummy",
            status: "open",
            paymentUrl: "https://fixture.test/pay",
          },
        });
        await f.order.modules.billing.paymentIntentsToInvoices.create({
          data: { paymentIntentId: id, invoiceId: invoice.id },
        });
        await f.order.modules.billing.paymentIntentsToCurrencies.create({
          data: { paymentIntentId: id, currencyId: data.currencyId },
        });
        return invoice;
      });
    await f.subject.ecommerceOrderCheckout({
      id: f.buyer.id,
      provider: "dummy",
      email: "buyer@example.test",
      ecommerceModule: { orders: [{ id: nextId }] },
    });
    const reservations =
      await f.order.ordersToBillingModulePaymentIntents.findSelection(
        where("orderId", nextId),
      );
    expect(reservations).toHaveLength(recurrence === "each" ? 2 : 1);
    const payment = await f.intents.findById({
      id: reservations[0].billingModulePaymentIntentId,
    });
    expect(payment).toMatchObject({ amount: expectedAmount, type: "one_off" });
    const deliveries = reservations.filter(
      (link) => link.purchaseSnapshot.charge.role === "delivery",
    );
    expect(deliveries).toHaveLength(recurrence === "each" ? 1 : 0);
    if (recurrence === "each") {
      expect(deliveries[0].purchaseSnapshot.charge).toMatchObject({
        offerId: receipt.id,
        storeId: contractor.id,
        providerStoreId: contractor.id,
        recurrence: "each",
      });
    }
  },
);

it.each(["digital", "legacy-digital", "physical", "physical-cancel"])(
  "prepares one local Stripe period on the final day with %s fulfillment",
  async (kind) => {
    const f = await fixture("subscription");
    let stockAttributeId: string | undefined;
    if (kind.startsWith("physical")) {
      await f.order.module.product.update({
        id: f.item.id,
        data: { kind: "physical" },
      });
      const delivery = await f.order.module.product.create({
        data: {
          slug: `stripe-delivery-${randomUUID()}`,
          type: "one_off",
          kind: "service",
        },
      });
      const attributes =
        await f.order.module.product.module.productsToAttributes.find(
          where("productId", f.item.id),
        );
      for (const link of attributes) {
        await f.order.module.product.module.productsToAttributes.create({
          data: { productId: delivery.id, attributeId: link.attributeId },
        });
      }
      const receipt = await f.offers.create({
        data: {
          productId: delivery.id,
          storeId: f.store.id,
          sku: `stripe-receipt-${randomUUID()}`,
          settings: { receiptMethod: "electronic" },
        },
      });
      await f.publish(delivery.id, receipt.id);
      await f.offerAttributes.create({
        data: { storesToProductsId: receipt.id, attributeId: f.price.id },
      });
      const [merchandise] = await f.offers.find(where("productId", f.item.id));
      await f.services.offerLinks.create({
        data: {
          sourceStoresToProductsId: merchandise.id,
          targetStoresToProductsId: receipt.id,
          variant: "delivery",
          recurrence: "each",
        },
      });
      await db
        .insert(AttributeKeyTable)
        .values({ slug: "stock_quantity", field: "number" })
        .onConflictDoNothing();
      const [stockKey] = await db
        .select()
        .from(AttributeKeyTable)
        .where(eq(AttributeKeyTable.slug, "stock_quantity"));
      const stock = await f.order.module.product.module.attribute.create({
        data: { number: "3" },
      });
      stockAttributeId = stock.id;
      await f.attributeKey.module.attributeKeysToAttributes.create({
        data: { attributeKeyId: stockKey.id, attributeId: stock.id },
      });
      await f.offerAttributes.create({
        data: { storesToProductsId: merchandise.id, attributeId: stock.id },
      });
    }
    const cart = await f.createCart();
    const payment = await f.attachPayment(
      cart.id,
      "requires_payment_method",
      "open",
    );
    const periodAmount = payment.intent.amount;
    await f.intents.update({
      id: payment.intent.id,
      data: { ...payment.intent, type: "subscription" },
    });
    await f.invoices.update({
      id: payment.invoice.id,
      data: {
        ...payment.invoice,
        provider: "stripe",
        providerId: `in_initial_${cart.id}`,
      },
    });
    await f.subjectRepository.withSubjectLock({ subjectId: f.buyer.id }, () =>
      f.intents.prepareCheckoutDispatch({
        id: payment.intent.id,
        provider: "stripe",
        currencyId: f.money.id,
        metadata: { email: "period@example.test" },
      }),
    );
    (f.proceed as any).ecommerceOrderRenewal = (props: any) =>
      f.subject.ecommerceModuleOrderRenewal(props);
    const firstStart = Math.floor(Date.now() / 1000) - 3600;
    const subscription = {
      id: `sub_${cart.id}`,
      metadata: { paymentIntentId: payment.intent.id },
      status: "active",
    };
    const remote = (id: string, start: number, reason: string) => ({
      id,
      object: "invoice",
      subscription: subscription.id,
      created: start,
      billing_reason: reason,
      currency: f.money.slug,
      status: "paid",
      amount_due: periodAmount * 100,
      amount_paid: periodAmount * 100,
      payment_intent: {
        id: "pi_" + id,
        currency: f.money.slug,
        status: "succeeded",
        amount_received: periodAmount * 100,
        latest_charge: {
          id: "ch_" + id,
          amount_captured: periodAmount * 100,
          status: "succeeded",
          currency: f.money.slug,
          payment_intent: "pi_" + id,
          balance_transaction: "txn_" + id,
        },
      },
      lines: {
        has_more: false,
        data: [
          {
            currency: f.money.slug,
            parent: {
              subscription_item_details: {
                subscription: subscription.id,
                proration: false,
              },
            },
            period: { start, end: start + 86400 },
          },
        ],
      },
    });
    const first = remote(
      `in_initial_${cart.id}`,
      firstStart,
      "subscription_create",
    );
    const cycle = remote(
      `in_cycle_${cart.id}`,
      firstStart + 86400,
      "subscription_cycle",
    );
    const remoteInvoices = [first];
    const createRemote = jest.fn(() => {
      throw new Error(
        "Scheduled preparation must not create a provider charge",
      );
    });
    mockStripeClient = {
      invoices: {
        retrieve: jest.fn(async (id) =>
          remoteInvoices.find((invoice) => invoice.id === id),
        ),
        list: jest.fn(() => ({
          async *[Symbol.asyncIterator]() {
            yield* remoteInvoices;
          },
        })),
      },
      subscriptions: {
        retrieve: jest.fn().mockResolvedValue(subscription),
        create: createRemote,
        update: jest.fn(),
      },
      checkout: { sessions: { create: createRemote } },
    };
    await f.subject.ecommerceModuleOrderStripePayment.webhook({
      data: { object: first },
    } as any);
    await f.check(cart.id);
    await f.proceed.execute({ subjectId: f.buyer.id });
    expect(
      await f.order.find(where("subscriptionSourceOrderId", cart.id)),
    ).toHaveLength(0);
    if (kind === "legacy-digital") {
      const legacyLines = await f.lines.findSelection(
        where("orderId", cart.id),
      );
      for (const line of legacyLines) {
        await f.lines.updateSelection({
          id: line.id,
          data: {
            offerId: null,
          },
        });
      }
      const legacyPayments =
        await f.order.ordersToBillingModulePaymentIntents.findSelection(
          where("orderId", cart.id),
        );
      for (const link of legacyPayments) {
        await f.order.ordersToBillingModulePaymentIntents.updateSelection({
          id: link.id,
          data: { purchaseSnapshot: null, offerId: null, orderLineId: null },
        });
      }
      const accepted = await f.order.findById({ id: cart.id });
      await f.order.repository.updateFirstByField("id", cart.id, {
        subscriptionPeriodStartsAt: new Date(
          accepted.subscriptionPeriodStartsAt.getTime() + 789,
        ),
        subscriptionPeriodEndsAt: new Date(
          accepted.subscriptionPeriodEndsAt.getTime() + 789,
        ),
        subscriptionScheduledStartsAt: null,
        subscriptionScheduledEndsAt: null,
        subscriptionProviderInvoiceId: null,
      });
    }
    const original = await f.order.findById({ id: cart.id });
    expect(original.subscriptionPeriodInvoiceId).toBe(payment.invoice.id);
    expect(await f.productGrants()).toHaveLength(1);
    const provider = jest.spyOn(api, "ecommerceModuleOrderPaymentProvider");
    const preparations = await Promise.all([
      f.subject.ecommerceModuleOrderRenewal({
        subjectId: f.buyer.id,
        orderId: cart.id,
      }),
      f.subject.ecommerceModuleOrderRenewal({
        subjectId: f.buyer.id,
        orderId: cart.id,
      }),
    ]);
    const next = await f.order.find(
      where("subscriptionSourceOrderId", cart.id),
    );
    expect(next).toHaveLength(1);
    expect(preparations).toEqual([
      { orderId: next[0].id },
      { orderId: next[0].id },
    ]);
    const links =
      await f.order.ordersToBillingModulePaymentIntents.findSelection(
        where("orderId", next[0].id),
      );
    const intentIds = [
      ...new Set<string>(
        links.map((link: any) => link.billingModulePaymentIntentId),
      ),
    ];
    expect(intentIds).toHaveLength(1);
    const invoiceLinks =
      await f.order.modules.billing.paymentIntentsToInvoices.find(
        where("paymentIntentId", intentIds[0]),
      );
    expect(invoiceLinks).toHaveLength(1);
    const draft = await f.invoices.findById({ id: invoiceLinks[0].invoiceId });
    expect(draft).toMatchObject({
      provider: "stripe",
      providerId: null,
      status: "draft",
      amount: periodAmount,
    });
    if (stockAttributeId) {
      expect(
        (
          await f.order.module.product.module.attribute.findById({
            id: stockAttributeId,
          })
        ).number,
      ).toBe("2");
      expect(
        links.find(
          (link: any) => link.purchaseSnapshot.charge.role === "product",
        ).reservationStatus,
      ).toBe("held");
    }
    if (kind === "physical-cancel") {
      await f.order.update({
        id: cart.id,
        data: { status: "requested_cancelation" },
      });
      await f.proceed.execute({ subjectId: f.buyer.id });
      expect((await f.order.findById({ id: next[0].id })).status).toBe(
        "canceled",
      );
      expect((await f.invoices.findById({ id: draft.id })).status).toBe("void");
      const released =
        await f.order.ordersToBillingModulePaymentIntents.findSelection(
          where("orderId", next[0].id),
        );
      expect(
        released.every((link: any) => link.reservationStatus === "released"),
      ).toBe(true);
      expect(mockStripeClient.subscriptions.update).toHaveBeenCalledWith(
        subscription.id,
        { cancel_at_period_end: true },
      );
      expect(createRemote).not.toHaveBeenCalled();
      expect(provider).not.toHaveBeenCalled();
      return;
    }
    expect(provider).not.toHaveBeenCalled();
    remoteInvoices.push(cycle);
    await Promise.all([
      f.subject.ecommerceModuleOrderStripePayment.webhook({
        data: { object: cycle },
      } as any),
      f.subject.ecommerceModuleOrderStripePayment.webhook({
        data: { object: cycle },
      } as any),
    ]);
    await f.check(next[0].id);
    await f.proceed.execute({ subjectId: f.buyer.id });
    await f.proceed.execute({ subjectId: f.buyer.id });
    const settled = await f.invoices.findById({ id: draft.id });
    expect(settled).toMatchObject({
      id: draft.id,
      status: "paid",
      providerId: cycle.id,
    });
    expect(
      await f.order.modules.billing.paymentIntentsToInvoices.find(
        where("paymentIntentId", intentIds[0]),
      ),
    ).toHaveLength(1);
    const originalAfter = await f.order.findById({ id: cart.id });
    expect(originalAfter.subscriptionPeriodInvoiceId).toBe(
      original.subscriptionPeriodInvoiceId,
    );
    expect(originalAfter.subscriptionPeriodStartsAt).toEqual(
      original.subscriptionPeriodStartsAt,
    );
    expect(originalAfter.subscriptionPeriodEndsAt).toEqual(
      original.subscriptionPeriodEndsAt,
    );
    const accepted = await f.order.findById({ id: next[0].id });
    expect(accepted.subscriptionPeriodInvoiceId).toBe(draft.id);
    expect(accepted.subscriptionPeriodStartsAt).toEqual(
      new Date(cycle.lines.data[0].period.start * 1000),
    );
    expect(await f.productGrants()).toHaveLength(1);
    if (stockAttributeId) {
      expect(
        (
          await f.order.module.product.module.attribute.findById({
            id: stockAttributeId,
          })
        ).number,
      ).toBe("1");
    }
    expect(createRemote).not.toHaveBeenCalled();
    expect(provider).not.toHaveBeenCalled();
  },
);
