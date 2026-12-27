import { purgeFixture } from "../../../../../../../../../../../../../../../tools/testing/purge-fixture";
import type { Repository as GrantsRepository } from "@sps/rbac/relations/subjects-to-roles/backend/app/api/src/lib/repository";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@sps/providers-db";
import { Table as BroadcastChannel } from "@sps/broadcast/models/channel/backend/repository/database";
import { Table as BroadcastMessage } from "@sps/broadcast/models/message/backend/repository/database";
import { Table as ChannelMessage } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";
import { Service as OrderLifecycleService } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/startup/lifecycle";
import { randomUUID } from "node:crypto";
import { Service } from "../../../../startup/ecommerce/order/proceed";
import { Repository as SubjectRepository } from "../../../../../repository";
import { Configuration as SubjectConfiguration } from "../../../../../configuration";
import { Repository as OrderRepository } from "@sps/ecommerce/models/order/backend/app/api/src/lib/repository";
import { Configuration as OrderConfiguration } from "@sps/ecommerce/models/order/backend/app/api/src/lib/configuration";
import { Repository as InvoiceRepository } from "@sps/billing/models/invoice/backend/app/api/src/lib/repository";
import { Configuration as InvoiceConfiguration } from "@sps/billing/models/invoice/backend/app/api/src/lib/configuration";
import { Repository as RoleRepository } from "@sps/rbac/models/role/backend/app/api/src/lib/repository";
import { Configuration as RoleConfiguration } from "@sps/rbac/models/role/backend/app/api/src/lib/configuration";
import { Repository as CurrencyRepository } from "@sps/billing/models/currency/backend/app/api/src/lib/repository";
import { Configuration as CurrencyConfiguration } from "@sps/billing/models/currency/backend/app/api/src/lib/configuration";
import { Service as PeriodService } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/startup/subscription-period";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as SubjectOrder } from "@sps/rbac/relations/subjects-to-ecommerce-module-orders/backend/repository/database";
import {
  createAppAssembly,
  scopeDependencyKey,
  consistencyContext,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { configureSubjectRecordAccess } from "../../../../../bootstrap";
import { Service as PaymentIntent } from "@sps/billing/models/payment-intent/backend/app/api/src/lib/service";

describe("paid order atomic fulfillment", () => {
  const assembly = createAppAssembly();
  const subjectService = configureSubjectRecordAccess(assembly);
  const subjects = new SubjectRepository(new SubjectConfiguration(), assembly);
  const orders = new OrderRepository(new OrderConfiguration(), assembly);
  const invoices = new InvoiceRepository(new InvoiceConfiguration(), assembly);
  const roles = new RoleRepository(new RoleConfiguration(), assembly);
  const currencies = new CurrencyRepository(
    new CurrencyConfiguration(),
    assembly,
  );
  subjectService.configureRoleRevocation();
  const grants = subjectService.module.subjectsToRoles;
  const { wallet, walletsToCurrencies, transaction } =
    subjectService.modules.billing;
  const owners = subjectService.module.subjectsToBillingModuleWallets;
  const cleanup: (() => Promise<unknown>)[] = [];
  afterAll(async () => {
    const errors: unknown[] = [];
    for (const remove of cleanup.reverse()) {
      try {
        await remove();
      } catch (error) {
        errors.push(error);
      }
    }
    await getPostgresClient().end();
    resetPostgresClient();
    const kv = new KvProvider({ type: KV_PROVIDER }).client;
    if (kv.client && "disconnect" in kv.client) {
      kv.client.disconnect();
    }
    if (errors.length) {
      throw new AggregateError(
        errors,
        "Failed to remove order fulfillment fixtures",
      );
    }
  });

  /**
   * Given two buyers, one shared order and more than a page of expired subscriptions
   * When the scheduler processes only the first buyer twice
   * Then only that buyer receives renewal requests, including the last subscription.
   */
  it("reaches the owner's last subscription without renewing for another buyer", async () => {
    const rollback = new Error("Discard renewal queue fixture");
    const assembly = createAppAssembly();
    const subject = configureSubjectRecordAccess(assembly);
    const requested: { subjectId: string; orderId: string }[] = [];
    const scheduler = new Service({
      module: subject.module,
      modules: subject.modules,
      repository: new SubjectRepository(new SubjectConfiguration(), assembly),
      notify: (props) => subject.notify(props),
      ecommerceProductCheckout: (props) =>
        subject.ecommerceProductCheckout(props),
      ecommerceOrderRenewal: async (request) => {
        requested.push(request);
        return {};
      },
    });

    await expect(
      withConsistencyTransaction(getDrizzle({}), async () => {
        const tx = consistencyContext.getStore()!.database!;
        const [buyer, other] = await tx
          .insert(Subject)
          .values([{}, {}])
          .returning();
        const ids = Array.from({ length: 102 }, () => randomUUID()).sort();
        const [foreign, ...own] = ids;
        await tx.insert(Order).values(
          ids.map((id) => ({
            id,
            type: "history",
            status: "expired",
            subscriptionPeriodInvoiceId: randomUUID(),
          })),
        );
        const links = own.map((ecommerceModuleOrderId) => ({
          id: randomUUID(),
          subjectId: buyer.id,
          ecommerceModuleOrderId,
        }));
        await tx.insert(SubjectOrder).values([
          ...links,
          {
            id: randomUUID(),
            subjectId: other.id,
            ecommerceModuleOrderId: foreign,
          },
          {
            id: randomUUID(),
            subjectId: other.id,
            ecommerceModuleOrderId: own[0],
          },
        ]);
        // Catalogue enrichment is independent of which buyers and orders are due.
        const order = subject.modules.ecommerce.order;
        jest
          .spyOn(order, "findByIdExtended")
          .mockImplementation(async ({ id }) => {
            const record = await order.findById({ id });
            if (!record) throw new Error("Missing subscription");
            return {
              ...record,
              ordersToProducts: [],
              ordersToBillingModulePaymentIntents: [],
              ordersToBillingModuleCurrencies: [],
              ordersToFileStorageModuleFiles: [],
              checkoutAttributesByCurrency: {
                type: "subscription",
                amount: 5,
                interval: "month",
              },
            };
          });
        await scheduler.execute({ subjectId: buyer.id });
        expect(requested).toHaveLength(100);
        expect(requested.every(({ subjectId }) => subjectId === buyer.id)).toBe(
          true,
        );
        const first = requested.map(({ orderId }) => orderId);
        expect(new Set(first).size).toBe(100);
        expect(first).not.toContain(foreign);
        requested.length = 0;
        await scheduler.execute({ subjectId: buyer.id });
        expect(requested).toHaveLength(1);
        expect(requested[0].subjectId).toBe(buyer.id);
        expect([...first, requested[0].orderId].sort()).toEqual(own);
        throw rollback;
      }),
    ).rejects.toBe(rollback);
  }, 30000);

  it("rolls back subscription delivery and Role on failure, then retries without changing the wallet", async () => {
    const queuedOrders: string[] = [];
    const deleteJobs = async (slug: string, keys: string[]) => {
      if (!keys.length) return;
      const deliveries = db
        .select({ id: ChannelMessage.messageId })
        .from(ChannelMessage)
        .innerJoin(
          BroadcastChannel,
          eq(BroadcastChannel.id, ChannelMessage.channelId),
        )
        .where(
          and(
            eq(BroadcastChannel.slug, slug),
            inArray(ChannelMessage.deliveryKey, keys),
          ),
        );
      await db
        .delete(BroadcastMessage)
        .where(inArray(BroadcastMessage.id, deliveries));
    };
    cleanup.push(() =>
      deleteJobs(
        "ecommerce-order-payment-effects",
        queuedOrders.map((id) => `notification:${id}`),
      ),
    );
    const suffix = randomUUID();
    const subject = await subjects.insert({ slug: `issue-376-${suffix}` });
    let walletRoleId: string | undefined;
    cleanup.push(async () => {
      await purgeFixture(subjects, subject.id);
      if (walletRoleId) await purgeFixture(roles, walletRoleId);
    });
    const role = await roles.insert({
      slug: `issue-376-${suffix}`,
      title: `Issue 376 ${suffix}`,
    });
    cleanup.push(() => purgeFixture(roles, role.id));
    const adminSubject = await subjects.insert({
      slug: `issue-376-admin-${suffix}`,
    });
    cleanup.push(() => purgeFixture(subjects, adminSubject.id));
    const adminRole = await roles.insert({
      slug: `issue-376-admin-${suffix}`,
      title: `Issue 376 admin ${suffix}`,
    });
    cleanup.push(() => purgeFixture(roles, adminRole.id));
    const adminGrant = await grants.create({
      data: { subjectId: adminSubject.id, roleId: adminRole.id },
    });
    cleanup.push(() =>
      purgeFixture(grants.repository as GrantsRepository, adminGrant.id),
    );
    const recipients = [
      { subjectId: adminSubject.id, email: `admin-${suffix}@example.test` },
      { subjectId: subject.id, email: `owner-${suffix}@example.test` },
    ];
    for (const { subjectId, email } of recipients) {
      const identity = await subjectService.module.identity.create({
        data: { email },
      });
      cleanup.push(() =>
        purgeFixture(subjectService.module.identity.repository, identity.id),
      );
      const link = await subjectService.module.subjectsToIdentities.create({
        data: { subjectId, identityId: identity.id },
      });
      cleanup.push(() =>
        purgeFixture(
          subjectService.module.subjectsToIdentities.repository,
          link.id,
        ),
      );
    }
    const { notification } = subjectService.modules.notification;
    const { channel } = subjectService.modules.broadcast;
    const messages = () =>
      notification.find({
        params: {
          filters: {
            and: [
              {
                column: "reciever",
                method: "inArray",
                value: recipients.map(({ email }) => email),
              },
            ],
          },
        },
      });
    const jobs = async (slug: string, keys: string[]) => {
      const [row] = await channel.find({
        params: {
          filters: { and: [{ column: "slug", method: "eq", value: slug }] },
        },
      });
      return row ? channel.queue.states(row.id, keys) : [];
    };
    const paymentJobs = () =>
      jobs(
        "ecommerce-order-payment-effects",
        queuedOrders.map((id) => `notification:${id}`),
      );
    // Keep real notification scheduling and persistence, with delivery deferred.
    const deferDelivery = jest
      .spyOn(notification, "send")
      .mockResolvedValue(null);
    cleanup.push(async () => deferDelivery.mockRestore());
    cleanup.push(async () => {
      const saved = await messages();
      await deleteJobs(
        "notification-delivery",
        saved.map(({ id }) => id),
      );
      for (const { id } of saved)
        await purgeFixture(notification.repository, id);
    });
    const expectQueuedNotifications = async (orderIds: string[]) => {
      const saved = await messages();
      expect(saved).toHaveLength(orderIds.length * recipients.length);
      for (const id of orderIds) {
        for (const { email } of recipients) {
          expect(saved).toContainEqual(
            expect.objectContaining({
              reciever: email,
              data: expect.objectContaining({
                ecommerce: expect.objectContaining({
                  order: expect.objectContaining({ id, status: "delivering" }),
                }),
              }),
            }),
          );
        }
      }
      const effects = await paymentJobs();
      expect(effects).toHaveLength(orderIds.length);
      for (const effect of effects) expect(effect.finishedAt).toBeTruthy();
      const deliveries = await jobs(
        "notification-delivery",
        saved.map(({ id }) => id),
      );
      expect(deliveries).toHaveLength(saved.length);
    };
    const currency = await currencies.insert({
      slug: `issue-376-${suffix}`,
      title: "Wallet test currency",
      symbol: "$",
      minorUnitDigits: 8,
    });
    cleanup.push(() => purgeFixture(currencies, currency.id));
    const paymentCurrency = await currencies.insert({
      slug: `issue-376-pay-${suffix}`,
      title: "Synthetic payment currency",
      symbol: "$",
    });
    cleanup.push(() => purgeFixture(currencies, paymentCurrency.id));
    const account = await wallet.create({
      data: { currencyMode: "single", allowedCurrencyIds: [currency.id] },
    });
    cleanup.push(() => purgeFixture(wallet.repository, account.id));
    const owner = await owners.create({
      data: {
        subjectId: subject.id,
        billingModuleWalletId: account.id,
      },
    });
    cleanup.push(() => purgeFixture(owners.repository, owner.id));
    walletRoleId = await subjectService.protectedContent.existingPersonalRoleId(
      subject.id,
    );
    await walletsToCurrencies.applyDelta(account.id, currency.id, "37.125");
    const [balance] = await walletsToCurrencies.find({
      params: {
        filters: {
          and: [{ column: "walletId", method: "eq", value: account.id }],
        },
      },
    });
    cleanup.push(() =>
      purgeFixture(walletsToCurrencies.repository, balance.id),
    );
    let checkoutCurrency = currency;
    let checkoutAmount = 0;
    const order = await orders.insert({
      type: "history",
      status: "paid",
      comment: "issue-376-atomic-fulfillment",
    });
    cleanup.push(() => purgeFixture(orders, order.id));
    queuedOrders.push(order.id);
    const invoice = await invoices.insert({
      status: "paid",
      amount: 0,
      provider: "dummy",
    });
    cleanup.push(() => purgeFixture(invoices, invoice.id));
    let activeOrderId = order.id;
    let activeInvoices = [invoice.id];
    let productType = "subscription";
    const readExtended = async () =>
      ({
        ...(await orders.findFirstByField("id", activeOrderId)),
        checkoutAttributesByCurrency: {
          amount: checkoutAmount,
          type: productType,
          interval: "day",
        },
        ordersToProducts: [{ productId: "synthetic-product", product: {} }],
        ordersToBillingModulePaymentIntents: [
          {
            billingModulePaymentIntent: {
              status: "succeeded",
              type: "one_off",
              paymentIntentsToInvoices: await Promise.all(
                activeInvoices.map(async (id) => ({
                  invoice: await invoices.findFirstByField("id", id),
                })),
              ),
              paymentIntentsToCurrencies: [{ currency: checkoutCurrency }],
            },
          },
        ],
        ordersToFileStorageModuleFiles: [],
      }) as any;
    const period = new PeriodService({
      paymentIntent: PaymentIntent.prototype,
      findByIdExtended: readExtended,
      findById: ({ id }) => orders.findFirstByField("id", id),
      writeSubscriptionPeriod: (props) =>
        new OrderLifecycleService(orders).writeSubscriptionPeriod(props),
    });
    const service = new Service({
      repository: subjects,
      module: {
        identity: {} as any,
        role: Object.create({ find: async () => [adminRole] } as any, {
          module: {
            value: {
              rolesToEcommerceModuleProducts: {
                find: async () => [
                  {
                    ecommerceModuleProductId: "synthetic-product",
                    roleId: role.id,
                  },
                ],
              } as any,
            },
          },
        }),
        subjectsToEcommerceModuleOrders: {
          find: async () => [
            { subjectId: subject.id, ecommerceModuleOrderId: activeOrderId },
          ],
        } as any,
        subjectsToRoles: grants,
        subjectsToBillingModuleWallets: owners,
        subjectsToBillingModuleTransactions:
          subjectService.module.subjectsToBillingModuleTransactions,
        subjectsToIdentities: {} as any,
      },
      modules: {
        billing: { transaction } as any,
        crm: {} as any,
        social: {} as any,
        ecommerce: {
          order: {
            paymentEffects:
              subjectService.modules.ecommerce.order.paymentEffects,
            paymentIntent: PaymentIntent.prototype,
            hasSharedSubscriptionRenewal: async () => false,
            lockForLifecycle: (props) => orders.lockForLifecycle(props),
            findByIdExtended: readExtended,
            assertSubscriptionPayment: (props) => period.assertPayment(props),
            acceptSubscriptionPeriod: (props) => period.execute(props),
            find: async (props) => {
              const current = await orders.findFirstByField(
                "id",
                activeOrderId,
              );
              const status = props.params.filters.and.find(
                (filter) => filter.column === "status",
              );
              return !status || current.status === status.value
                ? [current]
                : [];
            },
            update: ({ id, data }) => orders.updateFirstByField("id", id, data),
          },
          storesToProducts: { find: async () => [] },
        } as any,
        notification: subjectService.modules.notification,
      },
      notify: (props) => subjectService.notify(props),
      ecommerceProductCheckout: async () => undefined,
    });
    const input = {
      order: await readExtended(),
      extendedOrder: await readExtended(),
      subjectToEcommerceModuleOrder: {
        subjectId: subject.id!,
        ecommerceModuleOrderId: order.id!,
      },
    };
    const keys = [
      scopeDependencyKey("public.sps_ee_order", "id", order.id!),
      scopeDependencyKey("public.sps_rc_ss_to_rs_3nw", "st_id", subject.id!),
      scopeDependencyKey("public.sps_bg_wallet_currency", "id", balance.id),
    ];
    const versions = async () => {
      const rows =
        await getPostgresClient()`SELECT key,version::text AS version FROM sps_consistency.generation WHERE key = ANY(${keys}::text[])`;
      return keys.map(
        (key) => rows.find((row) => row.key === key)?.version ?? "0",
      );
    };
    const productGrants = () =>
      grants.find({
        params: {
          filters: {
            and: [
              { column: "subjectId", method: "eq", value: subject.id },
              { column: "roleId", method: "eq", value: role.id },
            ],
          },
        },
      });
    const before = await versions();
    const total = () => walletsToCurrencies.total(account.id, currency.id);
    const acceptPeriod = jest
      .spyOn(service.modules.ecommerce.order, "acceptSubscriptionPeriod")
      .mockImplementationOnce(async (props) => {
        await period.execute(props);
        throw new Error("Synthetic delivery failure");
      });
    await expect(service.fromPaidStatus(input)).rejects.toThrow(
      "Synthetic delivery failure",
    );
    const failed = await orders.findFirstByField("id", order.id);
    expect(failed.status).toBe("paid");
    expect(failed.subscriptionPeriodInvoiceId).toBeNull();
    expect(await productGrants()).toHaveLength(0);
    expect(await total()).toBe("37.125");
    expect(await versions()).toEqual(before);
    expect(await paymentJobs()).toEqual([]);
    expect(await messages()).toEqual([]);
    acceptPeriod.mockRestore();
    await Promise.all(
      Array.from({ length: 5 }, () => service.fromPaidStatus(input)),
    );
    expect((await orders.findFirstByField("id", order.id)).status).toBe(
      "delivering",
    );
    expect(
      (await orders.findFirstByField("id", order.id))
        .subscriptionPeriodInvoiceId,
    ).toBe(invoice.id);
    expect(await total()).toBe("37.125");
    expect(await productGrants()).toHaveLength(1);
    await expectQueuedNotifications([order.id]);
    const after = await versions();
    expect(BigInt(after[0])).toBeGreaterThan(BigInt(before[0]));
    expect(BigInt(after[1])).toBeGreaterThan(BigInt(before[1]));
    expect(after[2]).toBe(before[2]);

    const renewal = await invoices.insert({
      status: "open",
      amount: 0,
      provider: "dummy",
    });
    cleanup.push(() => purgeFixture(invoices, renewal.id));
    activeInvoices.push(renewal.id);
    const freshProps = async () => ({
      order: await readExtended(),
      extendedOrder: await readExtended(),
      subjectToEcommerceModuleOrder: {
        subjectId: subject.id,
        ecommerceModuleOrderId: activeOrderId,
      },
    });
    await service.fromPaidStatus(await freshProps());
    expect(await total()).toBe("37.125");
    await invoices.updateFirstByField("id", renewal.id, {
      ...renewal,
      status: "paid",
    });
    await Promise.all(
      [1, 2, 3].map(async () => service.fromPaidStatus(await freshProps())),
    );
    expect(
      (await orders.findFirstByField("id", order.id))
        .subscriptionPeriodInvoiceId,
    ).toBe(invoice.id);
    expect(await total()).toBe("37.125");
    await expectQueuedNotifications([order.id]);

    const secondOrder = await orders.insert({
      type: "history",
      status: "paid",
    });
    cleanup.push(() => purgeFixture(orders, secondOrder.id));
    queuedOrders.push(secondOrder.id);
    const secondInvoice = await invoices.insert({
      status: "paid",
      amount: 0,
      provider: "dummy",
    });
    cleanup.push(() => purgeFixture(invoices, secondInvoice.id));
    activeOrderId = secondOrder.id;
    activeInvoices = [secondInvoice.id];
    await service.fromPaidStatus(await freshProps());
    expect(await total()).toBe("37.125");
    expect((await orders.findFirstByField("id", order.id)).status).toBe(
      "delivering",
    );
    expect((await orders.findFirstByField("id", secondOrder.id)).status).toBe(
      "delivering",
    );
    await expectQueuedNotifications([order.id, secondOrder.id]);

    const packOrder = await orders.insert({ type: "history", status: "paid" });
    cleanup.push(() => purgeFixture(orders, packOrder.id));
    queuedOrders.push(packOrder.id);
    checkoutCurrency = paymentCurrency;
    checkoutAmount = 20;
    const packInvoice = await invoices.insert({
      status: "paid",
      amount: checkoutAmount,
      provider: "dummy",
    });
    cleanup.push(() => purgeFixture(invoices, packInvoice.id));
    activeOrderId = packOrder.id;
    activeInvoices = [packInvoice.id];
    productType = "one_off";
    await Promise.all(
      [1, 2, 3].map(async () => service.fromPaidStatus(await freshProps())),
    );
    expect(
      await walletsToCurrencies.total(account.id, paymentCurrency.id),
    ).toBe("0");
    expect(await total()).toBe("37.125");
    expect((await orders.findFirstByField("id", packOrder.id)).status).toBe(
      "approving",
    );

    activeOrderId = secondOrder.id;
    activeInvoices = [secondInvoice.id];
    checkoutCurrency = currency;
    checkoutAmount = 0;
    productType = "subscription";
    await new OrderLifecycleService(orders).revokeSubscription({
      id: secondOrder.id,
    });
    await orders.updateFirstByField("id", secondOrder.id, { status: "paid" });
    await service.fromPaidStatus(await freshProps());
    expect(await total()).toBe("37.125");
  });
});
