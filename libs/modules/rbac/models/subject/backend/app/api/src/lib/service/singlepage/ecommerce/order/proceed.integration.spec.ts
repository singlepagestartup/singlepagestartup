import { Service as OrderLifecycleService } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/startup/lifecycle";
import { randomUUID } from "node:crypto";
import { Service } from "../../../startup/ecommerce/order/proceed";
import { Repository as SubjectRepository } from "../../../../repository";
import { Configuration as SubjectConfiguration } from "../../../../configuration";
import { Repository as OrderRepository } from "@sps/ecommerce/models/order/backend/app/api/src/lib/repository";
import { Configuration as OrderConfiguration } from "@sps/ecommerce/models/order/backend/app/api/src/lib/configuration";
import { Repository as InvoiceRepository } from "@sps/billing/models/invoice/backend/app/api/src/lib/repository";
import { Configuration as InvoiceConfiguration } from "@sps/billing/models/invoice/backend/app/api/src/lib/configuration";
import { Repository as RoleRepository } from "@sps/rbac/models/role/backend/app/api/src/lib/repository";
import { Configuration as RoleConfiguration } from "@sps/rbac/models/role/backend/app/api/src/lib/configuration";
import { Repository as CurrencyRepository } from "@sps/billing/models/currency/backend/app/api/src/lib/repository";
import { Configuration as CurrencyConfiguration } from "@sps/billing/models/currency/backend/app/api/src/lib/configuration";
import { Repository as GrantsRepository } from "@sps/rbac/relations/subjects-to-roles/backend/app/api/src/lib/repository";
import { Configuration as GrantsConfiguration } from "@sps/rbac/relations/subjects-to-roles/backend/app/api/src/lib/configuration";
import { Service as GrantsService } from "@sps/rbac/relations/subjects-to-roles/backend/app/api/src/lib/service";
import { Service as PeriodService } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/startup/subscription-period";
import {
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { createAppAssembly, scopeDependencyKey } from "@sps/shared-backend-api";
import { configureSubjectRecordAccess } from "../../../../bootstrap";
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
  const grantRepository = new GrantsRepository(
    new GrantsConfiguration(),
    assembly,
  );
  const grants = new GrantsService(grantRepository);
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

  it("rolls back subscription delivery and Role on failure, then retries without changing the wallet", async () => {
    const queuedOrders: string[] = [];
    cleanup.push(async () => {
      const keys = queuedOrders.map((id) => `notification:${id}`);
      await getPostgresClient()`
        DELETE FROM sps_bt_message AS message
        USING sps_bt_cs_to_ms_34z AS link, sps_bt_channel AS channel
        WHERE message.id = link.me_id AND link.cl_id = channel.id
          AND channel.slug = 'ecommerce-order-payment-effects'
          AND link.delivery_key = ANY(${keys}::text[])
      `;
    });
    const suffix = randomUUID();
    const subject = await subjects.insert({ slug: `issue-376-${suffix}` });
    cleanup.push(() => subjects.deleteFirstByField("id", subject.id));
    const role = await roles.insert({
      slug: `issue-376-${suffix}`,
      title: `Issue 376 ${suffix}`,
    });
    cleanup.push(() => roles.deleteFirstByField("id", role.id));
    const currency = await currencies.insert({
      slug: `issue-376-${suffix}`,
      title: "Wallet test currency",
      symbol: "$",
      minorUnitDigits: 8,
    });
    cleanup.push(() => currencies.deleteFirstByField("id", currency.id));
    const paymentCurrency = await currencies.insert({
      slug: `issue-376-pay-${suffix}`,
      title: "Synthetic payment currency",
      symbol: "$",
    });
    cleanup.push(() => currencies.deleteFirstByField("id", paymentCurrency.id));
    const account = await wallet.create({
      data: { currencyMode: "single", allowedCurrencyIds: [currency.id] },
    });
    cleanup.push(() => wallet.delete({ id: account.id }));
    const owner = await owners.create({
      data: {
        subjectId: subject.id,
        billingModuleWalletId: account.id,
      },
    });
    cleanup.push(() => owners.delete({ id: owner.id }));
    await walletsToCurrencies.applyDelta(account.id, currency.id, "37.125");
    const [balance] = await walletsToCurrencies.find({
      params: {
        filters: {
          and: [{ column: "walletId", method: "eq", value: account.id }],
        },
      },
    });
    cleanup.push(() => walletsToCurrencies.delete({ id: balance.id }));
    let checkoutCurrency = currency;
    let checkoutAmount = 0;
    const order = await orders.insert({
      type: "history",
      status: "paid",
      comment: "issue-376-atomic-fulfillment",
    });
    cleanup.push(() => orders.deleteFirstByField("id", order.id));
    queuedOrders.push(order.id);
    const invoice = await invoices.insert({
      status: "paid",
      amount: 0,
      provider: "dummy",
    });
    cleanup.push(() => invoices.deleteFirstByField("id", invoice.id));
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
        role: Object.create({} as any, {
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
        notification: { template: { find: async () => [] } } as any,
      },
      notify: (props) => subjectService.notify(props),
      ecommerceProductCheckout: async () => undefined,
    });
    const admin = jest
      .spyOn(service, "notifyAdmin")
      .mockResolvedValue(undefined);
    const notifyOwner = jest
      .spyOn(service, "notifyOrderOwner")
      .mockResolvedValue(undefined);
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
    expect(
      await grants.find({
        params: {
          filters: {
            and: [{ column: "subjectId", method: "eq", value: subject.id }],
          },
        },
      }),
    ).toHaveLength(0);
    expect(await total()).toBe("37.125");
    expect(await versions()).toEqual(before);
    expect(admin).not.toHaveBeenCalled();
    expect(notifyOwner).not.toHaveBeenCalled();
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
    expect(
      await grants.find({
        params: {
          filters: {
            and: [{ column: "subjectId", method: "eq", value: subject.id }],
          },
        },
      }),
    ).toHaveLength(1);
    expect(admin).toHaveBeenCalledTimes(1);
    expect(notifyOwner).toHaveBeenCalledTimes(1);
    const after = await versions();
    expect(BigInt(after[0])).toBeGreaterThan(BigInt(before[0]));
    expect(BigInt(after[1])).toBeGreaterThan(BigInt(before[1]));
    expect(after[2]).toBe(before[2]);

    const renewal = await invoices.insert({
      status: "open",
      amount: 0,
      provider: "dummy",
    });
    cleanup.push(() => invoices.deleteFirstByField("id", renewal.id));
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
    expect(admin).toHaveBeenCalledTimes(1);
    expect(notifyOwner).toHaveBeenCalledTimes(1);

    const secondOrder = await orders.insert({
      type: "history",
      status: "paid",
    });
    cleanup.push(() => orders.deleteFirstByField("id", secondOrder.id));
    queuedOrders.push(secondOrder.id);
    const secondInvoice = await invoices.insert({
      status: "paid",
      amount: 0,
      provider: "dummy",
    });
    cleanup.push(() => invoices.deleteFirstByField("id", secondInvoice.id));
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
    expect(admin).toHaveBeenCalledTimes(2);
    expect(notifyOwner).toHaveBeenCalledTimes(2);

    const packOrder = await orders.insert({ type: "history", status: "paid" });
    cleanup.push(() => orders.deleteFirstByField("id", packOrder.id));
    queuedOrders.push(packOrder.id);
    checkoutCurrency = paymentCurrency;
    checkoutAmount = 20;
    const packInvoice = await invoices.insert({
      status: "paid",
      amount: checkoutAmount,
      provider: "dummy",
    });
    cleanup.push(() => invoices.deleteFirstByField("id", packInvoice.id));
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
