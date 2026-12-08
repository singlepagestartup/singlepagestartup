import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { and, eq } from "drizzle-orm";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import { signJwt } from "@sps/backend-utils";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { createService as createSubject } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { KV_PROVIDER } from "@sps/shared-utils";
import { createService as createWorker } from "@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/server";
import {
  orderWorkPath,
  protectedFileContentPath,
  type IOrderWorkView,
} from "@sps/rbac/models/subject/sdk/model";
import { Table as SocialMessage } from "@sps/social/models/message/backend/repository/database";
import { Table as PublicFile } from "@sps/file-storage/models/file/backend/repository/database";
import { Table as PaymentIntent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { Table as BroadcastMessage } from "@sps/broadcast/models/message/backend/repository/database";
import { Table as BroadcastDelivery } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";
import {
  linearFunnelDefinition,
  type ISaveFunnel,
} from "@sps/crm/models/funnel/sdk/model";
import { Provider as KvProvider } from "@sps/providers-kv";
import { getApiUrl, getRequiredEnv } from "../issue-154/test-utils/env";

import { workAccounts } from "../../test-utils/work-accounts";

const cleanup: Array<() => Promise<unknown>> = [];
const by = (column: string, value: string) => ({
  params: { filters: { and: [{ column, method: "eq" as const, value }] } },
});
const operator = () => ({
  "X-RBAC-SECRET-KEY": getRequiredEnv("RBAC_SECRET_KEY"),
});
async function request(path: string, init?: RequestInit) {
  const url = getApiUrl() + path;
  const response = await fetch(url, init);
  if (response.status !== 503) {
    return response;
  }
  const refusal = await response.clone().text();
  if (!refusal.includes("Request admission unavailable")) {
    return response;
  }
  await new Promise((resolve) => setTimeout(resolve, 1100));
  return fetch(url, init);
}
const json = (headers: Record<string, string>, data: unknown) => ({
  method: "POST",
  headers: { ...headers, "Content-Type": "application/json" },
  body: JSON.stringify(data),
});

afterEach(async () => {
  const failures: unknown[] = [];
  for (const remove of cleanup.splice(0).reverse()) {
    try {
      await remove();
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length) {
    throw new AggregateError(failures, "Unable to remove order fixture data");
  }
});

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const provider = new KvProvider({ type: KV_PROVIDER }).client;
  if (provider.client && "disconnect" in provider.client) {
    provider.client.disconnect();
  }
});

async function storeWorkAccounts(
  subjects: ReturnType<typeof createSubject>,
  storeId: string,
  orderId: string,
  ownerId: string,
  assignees: string[],
  checkout?: { buyerId: string; currencyId: string },
) {
  const { bank, open, storeWallet, usd } = await workAccounts(
    subjects,
    storeId,
    ownerId,
  );
  const wallets = [storeWallet];
  cleanup.push(async () => {
    await getPostgresClient().begin(async (sql) => {
      const transactions = await sql<{ transaction_id: string }[]>`
        select transaction_id from sps_bg_transaction_wallet
        where wallet_id = any(${wallets}::uuid[])
      `;
      const ids = transactions.map(({ transaction_id }) => transaction_id);
      await sql`delete from sps_rc_execution where id in (
        select execution_id from sps_rc_execution_transaction
        where billing_module_transaction_id = any(${ids}::uuid[])
      )`;
      await sql`delete from sps_ee_order_transaction
        where order_id = ${orderId} and transaction_id = any(${ids}::uuid[])`;
      await sql`delete from sps_bg_transaction_settlement
        where source_transaction_id = any(${ids}::uuid[])
           or target_transaction_id = any(${ids}::uuid[])`;
      await sql`delete from sps_bg_transaction where id = any(${ids}::uuid[])`;
      await sql`delete from sps_bg_wallet_currency where wallet_id = any(${wallets}::uuid[])`;
      await sql`delete from sps_ee_payment_wallet_assignment where stores_to_billing_module_wallets_id in
        (select id from sps_ee_store_wallet where wallet_id = any(${wallets}::uuid[]))`;
      await sql`delete from sps_ee_store_wallet where wallet_id = any(${wallets}::uuid[])`;
      await sql`delete from sps_rc_subject_wallet where wallet_id = any(${wallets}::uuid[])`;
      await sql`delete from sps_bg_wallet where id = any(${wallets}::uuid[])`;
    });
    await subjects.modules.ecommerce.store.delete({ id: bank.id });
  });
  for (const assignee of assignees) wallets.push(await open(assignee));
  await subjects.modules.billing.walletsToCurrencies.applyDelta(
    storeWallet,
    usd.id,
    "100",
  );
  if (checkout) {
    const payer = await open(checkout.buyerId, checkout.currencyId);
    const revenue = await open(ownerId, checkout.currencyId);
    wallets.push(payer, revenue);
    await subjects.modules.ecommerce.storesToBillingModuleWallets.assign({
      storeId,
      walletId: revenue,
      role: "revenue",
      currencyId: checkout.currencyId,
    });
    await subjects.modules.billing.walletsToCurrencies.applyDelta(
      payer,
      checkout.currencyId,
      "100",
    );
    return payer;
  }
  return undefined;
}

async function fixture(
  kind: "individual-service" | "physical-order",
  quantity = 1,
  fileDelivery?:
    | "direct"
    | "after-inspection"
    | "agent-delivery"
    | "agent-followup"
    | "agent-terminal"
    | "agent-legacy",
  fixedResult = false,
  walletCheckout = false,
) {
  const assembly = createAppAssembly();
  const subjects = createSubject(assembly);
  const { ecommerce, crm, billing } = subjects.modules;
  const db = getDrizzle({});
  const suffix = randomUUID();
  const actor = async (label: string) => {
    const who = await subjects.create({
      data: { slug: `issue418-${label}-${suffix}` },
    });
    const email = `issue418-${label}-${suffix}@example.test`;
    const identity = await subjects.module.identity.create({ data: { email } });
    await subjects.module.subjectsToIdentities.create({
      data: { subjectId: who.id, identityId: identity.id },
    });
    cleanup.push(async () => {
      await subjects.delete({ id: who.id });
      await subjects.module.identity.delete({ id: identity.id });
    });
    const token = await signJwt(
      { subjectId: who.id, type: "access", lifetimeInSeconds: 900 },
      getRequiredEnv("RBAC_JWT_SECRET"),
    );
    return { id: who.id, email, headers: { Authorization: `Bearer ${token}` } };
  };

  const [buyer, stranger, manager] = [
    await actor("buyer"),
    await actor("stranger"),
    await actor("manager"),
  ];
  if (walletCheckout) {
    const [buyerRole] = await subjects.module.role.find(by("slug", "user"));
    await subjects.module.subjectsToRoles.create({
      data: { subjectId: buyer.id, roleId: buyerRole.id },
    });
  }
  const store = await ecommerce.store.create({
    data: { slug: `issue418-${suffix}`, title: { en: "Fixture store" } },
  });
  cleanup.push(async () => {
    await getPostgresClient().begin(async (sql) => {
      const funnels =
        await sql`select id from sps_cm_funnel where store_id=${store.id}`;
      const funnelIds = funnels.map((row) => row.id);
      const tasks =
        await sql`select task_id from sps_cm_funnels_to_tasks where funnel_id=any(${funnelIds}::uuid[])`;
      const taskIds = tasks.map((row) => row.task_id);
      const stages =
        await sql`delete from sps_cm_funnels_to_stages where funnel_id=any(${funnelIds}::uuid[]) returning stage_id`;
      await sql`delete from sps_rc_execution where id in (
        select execution.execution_id
        from sps_rc_execution_task_stage execution
        join sps_cm_tasks_to_stages stage
          on stage.id = execution.crm_task_stage_id
        where stage.task_id = any(${taskIds}::uuid[])
      )`;
      await sql`delete from sps_cm_tasks_to_stages where task_id=any(${taskIds}::uuid[])`;
      await sql`delete from sps_cm_funnels_to_tasks where funnel_id=any(${funnelIds}::uuid[])`;
      await sql`delete from sps_cm_tasks_to_offers where task_id=any(${taskIds}::uuid[])`;
      await sql`delete from sps_cm_tasks_to_orders where task_id=any(${taskIds}::uuid[])`;
      await sql`delete from sps_cm_task where id=any(${taskIds}::uuid[])`;
      await sql`delete from sps_cm_stage where id=any(${stages.map((row) => row.stage_id)}::uuid[])`;
      await sql`delete from sps_cm_funnels_to_offers where funnel_id=any(${funnelIds}::uuid[])`;
      await sql`delete from sps_cm_funnel where id=any(${funnelIds}::uuid[])`;
    });
    await ecommerce.store.delete({ id: store.id });
  });
  await subjects.module.subjectsToEcommerceModuleStores.create({
    data: {
      subjectId: manager.id,
      ecommerceModuleStoreId: store.id,
      variant: "owner",
    },
  });
  const currency = await billing.currency.create({
    data: {
      title: "Fixture RUB",
      slug: `issue418-${suffix}`,
      symbol: "₽",
      minorUnitDigits: 2,
    },
  });
  cleanup.push(() => billing.currency.delete({ id: currency.id }));
  const { product, offer } = await subjects.ecommerceCatalog.createOffer({
    subjectId: manager.id,
    data: {
      storeId: store.id,
      product: {
        title: { en: "Fixture SKU" },
        kind: kind === "physical-order" ? "physical" : "service",
        formula: "unit_price * quantity",
      },
      prices: [{ currencyId: currency.id, amount: "25" }],
      settings: {
        requiresResultAcceptance: fixedResult,
        standalone: kind === "individual-service",
        ...(fixedResult && { workPaymentMode: "fixed-result" }),
      },
    },
  });
  cleanup.push(() => ecommerce.product.delete({ id: product.id }));
  cleanup.push(() => ecommerce.storesToProducts.delete({ id: offer.id }));
  const selection = await subjects.ecommerceModuleOrderCreate({
    subjectId: buyer.id,
    storeId: store.id,
    productId: product.id,
    offerId: offer.id,
    billingModuleCurrencyId: currency.id,
    quantity,
  });
  if (kind === "individual-service" && !fixedResult) {
    // These fulfillment fixtures represent carts placed before service pricing was required.
    await ecommerce.storesToProducts.update({
      id: offer.id,
      data: { settings: { ...offer.settings, requiresResultAcceptance: true } },
    });
  }
  const { orderId } = selection;
  cleanup.push(async () => {
    const saved = await ecommerce.order.work.findByOrder(orderId);
    const fileIds = [
      ...(saved?.files.flatMap((version) => [
        version.originalFileId,
        version.previewFileId,
      ]) ?? []),
      ...(saved?.receiptFileId ? [saved.receiptFileId] : []),
    ];
    const receipts = await ecommerce.ordersToFileStorageModuleFiles.find(
      by("orderId", orderId),
    );
    fileIds.push(
      ...receipts.flatMap((link) =>
        link.variant === "receipt-private"
          ? [link.fileStorageModuleFileId]
          : [],
      ),
    );
    const relation = ecommerce.order.ordersToBillingModulePaymentIntents;
    const intents = await relation.find(by("orderId", orderId));
    const invoiceIds = new Set<string>();
    for (const id of new Set(
      intents.map((link) => link.billingModulePaymentIntentId),
    )) {
      const invoiceLinks = await billing.paymentIntentsToInvoices.find(
        by("paymentIntentId", id),
      );
      for (const link of invoiceLinks) {
        invoiceIds.add(link.invoiceId);
      }
    }
    // Remove the fixture's evidence and payment selections before their file and line.
    await getPostgresClient().begin(async (sql) => {
      await sql`delete from sps_cm_task_event_order_file where order_file_id in
        (select id from sps_ee_os_to_fe_se_me_fs_b06 where or_id = ${orderId})`;
      await sql`delete from sps_ee_payment_order_line where order_line_id in
        (select id from sps_ee_os_to_ps_d4c where or_id = ${orderId})`;
    });
    await ecommerce.order.delete({ id: orderId });
    for (const id of new Set(
      intents.map((link) => link.billingModulePaymentIntentId),
    )) {
      await db.delete(PaymentIntent).where(eq(PaymentIntent.id, id));
    }
    for (const id of invoiceIds) {
      await db.delete(Invoice).where(eq(Invoice.id, id));
    }
    for (const id of new Set(fileIds)) {
      await subjects.modules.fileStorage.file.privateContent.delete({ id });
    }
  });
  const checkoutPermission =
    await subjects.module.role.module.permission.findOrCreate({
      data: {
        type: "HTTP",
        method: "POST",
        path: `/api/rbac/subjects/${buyer.id}/ecommerce-module/orders/checkout`,
      },
    });
  cleanup.push(() =>
    subjects.module.role.module.permission.delete({
      id: checkoutPermission.entity.id,
    }),
  );
  const initialStageId = "initial";
  const deliveryStages: ISaveFunnel["definition"]["stages"] =
    kind === "physical-order"
      ? [
          {
            id: "delivery",
            name: "Awaiting assembly",
            actions: [
              {
                id: "prepare",
                name: "Begin assembly",
                actors: ["system"],
                evidence: ["delivery"],
                deliveryStage: "preparing",
                nextStageId: "shipping",
              },
            ],
          },
          {
            id: "shipping",
            name: "Assembling",
            actions: [
              {
                id: "ship",
                name: "Ship",
                actors: ["system"],
                evidence: ["delivery"],
                deliveryStage: "in-transit",
                nextStageId: "carrier",
              },
            ],
          },
          {
            id: "carrier",
            name: "With carrier",
            actions: [
              {
                id: "deliver",
                name: "Hand over",
                actors: ["system"],
                evidence: ["delivery"],
                deliveryStage: "delivered",
                outcome: "completed",
              },
            ],
          },
        ]
      : [];
  const createAgent = async () => {
    const agent = await subjects.create({
      data: { variant: "agent", slug: `issue418-${randomUUID()}` },
    });
    const profile = await subjects.modules.social.profile.create({
      data: {
        variant: "artificial-intelligence",
        title: { en: "Order support" },
      },
    });
    await subjects.module.subjectsToSocialModuleProfiles.create({
      data: {
        subjectId: agent.id,
        socialModuleProfileId: profile.id,
        variant: "default",
      },
    });
    await subjects.module.subjectsToEcommerceModuleStores.create({
      data: {
        subjectId: agent.id,
        ecommerceModuleStoreId: store.id,
        variant: "crm-agent",
      },
    });
    cleanup.push(async () => {
      await subjects.modules.social.profile.delete({ id: profile.id });
      await subjects.delete({ id: agent.id });
    });
    return agent.id;
  };
  const supportAgent = fileDelivery?.startsWith("agent-")
    ? await createAgent()
    : undefined;
  const nextAgent =
    fileDelivery === "agent-followup" || fileDelivery === "agent-legacy"
      ? await createAgent()
      : undefined;
  const payerWalletId = supportAgent
    ? await storeWorkAccounts(
        subjects,
        store.id,
        orderId,
        manager.id,
        [supportAgent, ...(nextAgent ? [nextAgent] : [])],
        walletCheckout
          ? { buyerId: buyer.id, currencyId: currency.id }
          : undefined,
      )
    : undefined;
  const draft = await crm.funnel.save({
    storeId: store.id,
    name: `Fixture ${kind}`,
    kind,
    definition: {
      initialStageId,
      stages: [
        {
          id: initialStageId,
          name: "Open",
          ...(kind === "physical-order" && { behavior: "external-event" }),
          actions: [
            kind === "individual-service"
              ? {
                  id: "accept",
                  name: "Accept",
                  actors: ["system"],
                  evidence: ["result-accepted"],
                  nextStageId: "payment",
                }
              : {
                  id: "payment",
                  name: "Paid",
                  actors: ["system"],
                  evidence: ["external-event"],
                  nextStageId: "delivery",
                },
          ],
        },
        {
          id: "payment",
          name: "Awaiting payment",
          behavior: "external-event",
          ...(supportAgent &&
            fileDelivery !== "agent-delivery" && {
              defaultAssigneeSubjectId: supportAgent,
            }),
          actions: [
            {
              id: "paid",
              name: "Paid",
              actors: ["system"],
              evidence: ["external-event"],
              ...(fileDelivery && fileDelivery !== "agent-terminal"
                ? {
                    nextStageId:
                      fileDelivery === "after-inspection"
                        ? "inspection"
                        : fileDelivery === "agent-followup"
                          ? "followup"
                          : "file-delivery",
                  }
                : { outcome: "completed" }),
            },
          ],
        },
        ...(fileDelivery === "after-inspection"
          ? [
              {
                id: "inspection",
                name: "Inspect paid order",
                actions: [
                  {
                    id: "verified",
                    name: "Verified",
                    actors: ["manager" as const],
                    evidence: ["manual" as const],
                    nextStageId: "file-delivery",
                  },
                ],
              },
            ]
          : []),
        ...(fileDelivery &&
        (!supportAgent ||
          fileDelivery === "agent-delivery" ||
          fileDelivery === "agent-legacy")
          ? [
              {
                id: "file-delivery",
                name: "Release purchased file",
                ...(fileDelivery === "agent-delivery" && {
                  output: "chat" as const,
                  instruction: "Send the accepted original.",
                }),
                ...(supportAgent && {
                  defaultAssigneeSubjectId: supportAgent,
                }),
                actions: [
                  {
                    id: "issue-file",
                    name: "Deliver file",
                    actors: ["system" as const],
                    evidence: ["file-access" as const],
                    ...(nextAgent
                      ? { nextStageId: "followup" }
                      : { outcome: "completed" as const }),
                  },
                ],
              },
            ]
          : []),
        ...(nextAgent
          ? [
              {
                id: "followup",
                name: "Send the original",
                waiting: {
                  expectedEvent: "message" as const,
                  deadlineSeconds: 600,
                  reminderSeconds: [60],
                  completionEvidence: ["manual" as const],
                },
                output: "chat" as const,
                instruction:
                  "Send the accepted original if the order was paid.",
                defaultAssigneeSubjectId: nextAgent,
                actions: [
                  {
                    id: "close",
                    name: "Complete",
                    actors: ["manager" as const],
                    evidence: ["manual" as const, "message" as const],
                    outcome: "completed" as const,
                  },
                ],
              },
            ]
          : []),
        ...deliveryStages,
      ],
    },
  });
  const task = await crm.task.open({
    storeId: store.id,
    funnelId: draft.id,
    customerId: buyer.id,
    actorId: buyer.id,
    operationKey: randomUUID(),
    orderId,
    offerId: offer.id,
    productId: product.id,
  });
  const scope = { storeId: store.id, taskId: task.id };
  cleanup.push(async () => {
    const social = subjects.modules.social;
    const channels = await social.chatsToCrmModuleTasks.channels({
      taskId: task.id,
    });
    for (const { chatId, threadId } of channels) {
      const placements = await social.threadsToMessages.find(
        by("threadId", threadId),
      );
      for (const { messageId } of placements) {
        await db.delete(SocialMessage).where(eq(SocialMessage.id, messageId));
      }
      await social.thread.delete({ id: threadId });
      await social.chat.delete({ id: chatId });
    }
    for (const id of [buyer.id, manager.id]) {
      const profiles =
        await subjects.module.subjectsToSocialModuleProfiles.find(
          by("subjectId", id),
        );
      for (const { socialModuleProfileId } of profiles) {
        await social.profile.delete({ id: socialModuleProfileId });
      }
    }
  });
  if (kind === "physical-order") {
    await crm.task.assign({
      ...scope,
      assigneeId: manager.id,
      assigneeKind: "human",
      actorId: manager.id,
      expectedRevision: task.revision,
      operationKey: randomUUID(),
    });
  }
  const work = ecommerce.order.work;
  await work.register({
    ...scope,
    orderId,
    customerId: buyer.id,
    kind,
    ...(fixedResult && { offerId: offer.id }),
  });
  const route = orderWorkPath(buyer.id, orderId);
  const getWork = async () => {
    const response = await request(route + "?" + new URLSearchParams(scope), {
      headers: buyer.headers,
    });
    expect(response.status).toBe(200);
    return ((await response.json()) as { data: IOrderWorkView }).data;
  };
  const checkoutInput = (ids: string[]) => ({
    email: buyer.email,
    provider: "dummy" as const,
    ecommerceModule: { orders: ids.map((id) => ({ id })) },
  });
  const checkout = (ids = [orderId]) =>
    subjectApi.ecommerceModuleOrderCheckout({
      id: buyer.id,
      options: { headers: buyer.headers },
      data: checkoutInput(ids),
    });
  // Ordinary dummy checkout settles synchronously. Prepare an invoice without
  // dispatching to test an interval between checkout and payment confirmation.
  const preparePayment = async () => {
    await subjects.ecommerceOrderCheckout(
      { id: buyer.id, ...checkoutInput([orderId]) },
      { deferProviderCheckout: true },
    );
    const [orderLink] =
      await ecommerce.order.ordersToBillingModulePaymentIntents.find(
        by("orderId", orderId),
      );
    const [invoiceLink] = await billing.paymentIntentsToInvoices.find(
      by("paymentIntentId", orderLink.billingModulePaymentIntentId),
    );
    const invoice = await billing.invoice.findById({
      id: invoiceLink.invoiceId,
    });
    if (!invoice || invoice.status !== "draft") {
      throw new Error("Prepared test invoice is missing or already dispatched");
    }
    return invoice;
  };
  const webhook = (invoiceId: string) =>
    request(
      "/api/rbac/subjects/ecommerce-module/orders/payment-intents/dummy/webhook",
      json(operator(), { data: { id: invoiceId } }),
    );
  const check = () =>
    request(`/api/ecommerce/orders/${orderId}/check`, {
      method: "POST",
      headers: operator(),
    });
  const accept = async (fileId: string) => {
    const command = json(buyer.headers, {
      ...scope,
      operation: "accept",
      fileId,
      operationKey: randomUUID(),
    });
    return request(route, command);
  };
  return {
    assembly,
    payerWalletId,
    supportAgent,
    nextAgent,
    subjects,
    crm,
    ecommerce,
    billing,
    product,
    offer,
    db,
    buyer,
    stranger,
    manager,
    scope,
    work,
    orderId,
    lineId: selection.lineId,
    task,
    currency,
    route,
    getWork,
    checkout,
    preparePayment,
    webhook,
    check,
    accept,
  };
}

it("replaces an accepted result after correcting a legacy single-unit cart", async () => {
  const f = await fixture("individual-service", 2);
  const channel = await f.subjects.customerWork.ensureWorkspaceChannel(
    f.buyer.id,
    f.task,
  );
  const threadOrderStep = async () =>
    (await f.subjects.customerWork.viewForThread(f.buyer.id, channel.threadId))
      ?.workflow?.orderStep;
  expect(await threadOrderStep()).toBe("review");
  const publish = async (quantity: number) => {
    const quote = await f.ecommerce.storesToProducts.quote({
      offerId: f.offer.id,
      quantity,
      currencyId: f.currency.id,
      lineId: f.lineId,
    });
    return f.work.publishResult({
      ...f.scope,
      orderId: f.orderId,
      customerId: f.buyer.id,
      actorId: f.manager.id,
      currencyId: f.currency.id,
      price: quote.amount!,
      purchaseQuote: {
        version: quote.version,
        destination: {},
        charges: quote.charges,
        lines: [
          {
            id: f.lineId,
            offerId: f.offer.id,
            quantity,
            parentLineId: null,
          },
        ],
      },
      operationKey: randomUUID(),
      original: {
        name: "cover.png",
        mimeType: "image/png",
        bytes: Buffer.from(`original ${quantity}`),
      },
      preview: {
        name: "preview.jpg",
        mimeType: "image/jpeg",
        bytes: Buffer.from(`preview ${quantity}`),
      },
    });
  };
  const old = await publish(2);
  await f.ecommerce.product.update({
    id: f.product.id,
    data: { singleUnitPerOrder: true },
  });
  expect((await f.accept(old.id)).status).toBe(400);
  expect((await f.crm.task.get(f.scope)).stageId).toBe("initial");

  // Reproduce an acceptance recorded before the restriction was enabled.
  await f.ecommerce.product.update({
    id: f.product.id,
    data: { singleUnitPerOrder: false },
  });
  expect((await f.accept(old.id)).status).toBe(200);
  expect((await f.crm.task.get(f.scope)).stageId).toBe("payment");
  expect(await threadOrderStep()).toBe("ecommerce-module-order-payment");
  await f.ecommerce.product.update({
    id: f.product.id,
    data: { singleUnitPerOrder: true },
  });

  await expect(f.checkout()).rejects.toThrow(/one unit at a time/i);
  expect(
    await f.ecommerce.order.ordersToBillingModulePaymentIntents.find(
      by("orderId", f.orderId),
    ),
  ).toHaveLength(0);
  await f.subjects.ecommerceModuleOrderMutateCart({
    subjectId: f.buyer.id,
    orderId: f.orderId,
    lines: [{ id: f.lineId, quantity: 1 }],
  });
  expect(await f.getWork()).toMatchObject({
    acceptedFileId: null,
    state: "awaiting-result",
    files: [
      expect.objectContaining({ id: old.id, invalidatedByCartEdit: true }),
    ],
  });
  expect(await f.work.resultPriceForOrder(f.orderId)).toBeNull();
  expect((await f.accept(old.id)).status).toBe(409);
  expect((await f.crm.task.get(f.scope)).stageId).toBe("payment");
  await expect(f.checkout()).rejects.toThrow(/order is not awaiting payment/i);

  const corrected = await publish(1);
  expect((await f.accept(corrected.id)).status).toBe(200);
  expect((await f.crm.task.get(f.scope)).stageId).toBe("payment");
  const [invoice] = (await f.checkout()).billingModule.invoices;
  expect(Number(invoice.amount)).toBe(25);
});

it.each([
  { flow: "closure at review", staged: false, wallet: false },
  {
    flow: "provider payment followed by file delivery",
    staged: true,
    wallet: false,
  },
  {
    flow: "wallet payment followed by file delivery",
    staged: true,
    wallet: true,
  },
])("keeps the fixed result price ($flow)", async ({ staged, wallet }) => {
  const f = await fixture(
    "individual-service",
    1,
    staged ? "agent-delivery" : undefined,
    true,
    wallet,
  );
  const assignee = await f.subjects.create({ data: { variant: "agent" } });
  cleanup.push(() => f.subjects.delete({ id: assignee.id }));
  await f.subjects.customerWork.ensureWorkspaceChannel(f.buyer.id, f.task);
  const current = await f.crm.funnel.get(f.scope.storeId, f.task.funnelId);
  await f.crm.funnel.save({
    storeId: f.scope.storeId,
    funnelId: current.id,
    expectedRevision: current.revision,
    kind: current.kind,
    name: current.name,
    bindings: current.bindings,
    definition: linearFunnelDefinition({
      initialStageId: f.task.stageId,
      stages: [
        {
          id: f.task.stageId,
          name: "Produce",
          instruction: "Prepare the selected artwork.",
          evidenceInstruction: "The result is attached.",
          output: "image",
          actions: [],
        },
        {
          id: "review",
          name: "Review",
          instruction: "",
          actions: [
            {
              id: "accept",
              name: "Accept result",
              actors: ["system"],
              evidence: ["result-accepted"],
              ...(staged
                ? { nextStageId: "payment" }
                : { outcome: "completed" as const }),
            },
          ],
        },
        ...(staged
          ? current.definition.stages.filter(({ id }) =>
              ["payment", "file-delivery"].includes(id),
            )
          : []),
      ],
    }),
  });
  const task = await f.crm.task.get(f.scope);
  const assigned = await f.crm.task.assign({
    ...f.scope,
    assigneeId: assignee.id,
    assigneeKind: "ai",
    actorId: f.manager.id,
    expectedRevision: task.revision,
    operationKey: randomUUID(),
  });
  await f.subjects.ecommerceCatalog.setAttribute({
    subjectId: f.manager.id,
    data: {
      owner: { type: "offer", id: f.offer.id },
      key: "price",
      field: "number",
      type: "price",
      currencyId: f.currency.id,
      number: "90",
    },
  });
  expect(
    await f.ecommerce.storesToProducts.quote({
      offerId: f.offer.id,
      currencyId: f.currency.id,
      quantity: 1,
    }),
  ).toMatchObject({ amount: "90.00" });

  const publish = (name: string) =>
    f.subjects.orderWork.publishResultFromRun({
      ...f.scope,
      assigneeId: assignee.id,
      assignmentRevision: assigned.assignmentRevision,
      executionId: randomUUID(),
      original: {
        name: name + ".png",
        mimeType: "image/png",
        bytes: Buffer.from("original " + name),
      },
      preview: {
        name: name + ".jpg",
        mimeType: "image/jpeg",
        bytes: Buffer.from("preview " + name),
      },
    });
  const first = await publish("first");
  const result = await publish("revised");
  expect(result.id).not.toBe(first.id);
  for (const version of [first, result]) {
    expect(version).toMatchObject({
      price: "25.00000000",
      currencyId: f.currency.id,
      priceBasis: { kind: "fixed-result" },
    });
  }

  const latest = await f.crm.task.get(f.scope);
  const advanced = await f.crm.task.applyStageDecision({
    ...f.scope,
    stageId: latest.stageId,
    expectedRevision: latest.revision,
    assigneeId: assignee.id,
    expectedAssignmentRevision: latest.assignmentRevision,
    decision: "advance",
  });
  expect(advanced).toMatchObject({
    applied: true,
    task: { stageId: "review", status: "active" },
  });
  expect((await f.accept(first.id)).status).toBe(409);
  const accepted = await f.accept(result.id);
  if (!accepted.ok) {
    throw new Error(
      `Accepting the current result returned ${accepted.status}: ${await accepted.text()}`,
    );
  }
  const acceptedTask = await f.crm.task.get(f.scope);
  expect(acceptedTask).toMatchObject(
    staged
      ? { stageId: "payment", status: "active", outcome: null }
      : { stageId: "review", status: "closed", outcome: "completed" },
  );

  const cart = await f.subjects.ecommerceModuleOrderCartDetails({
    subjectId: f.buyer.id,
    orderId: f.orderId,
  });
  expect(cart).toMatchObject({
    fixedResultPrice: true,
    billingModuleCurrencyId: f.currency.id,
    totals: [{ total: 25 }],
    work: { state: "awaiting-payment" },
  });
  expect(await f.getWork()).toMatchObject({
    state: "awaiting-payment",
    acceptedFileId: result.id,
    paidFileId: null,
    result: null,
  });
  const originalPaths = [
    `${f.route}/artifacts/${result.originalFileId}`,
    protectedFileContentPath(f.buyer.id, result.originalFileId),
  ];
  const expectOriginalPrivate = async () => {
    for (const path of originalPaths) {
      for (const method of ["GET", "HEAD"]) {
        expect(
          (await request(path, { method, headers: f.buyer.headers })).ok,
        ).toBe(false);
      }
    }
  };
  await expectOriginalPrivate();
  const accountsPath = `/api/rbac/subjects/${f.buyer.id}/billing-module/accounts`;
  const terms = {
    walletId: f.payerWalletId,
    orderId: f.orderId,
    currencyId: f.currency.id,
  };
  let invoiceId: string | undefined;
  let settle: () => Promise<Response>;
  if (wallet) {
    const prepared = await request(
      accountsPath,
      json(f.buyer.headers, {
        data: { ...terms, operation: "preparePayment" },
      }),
    );
    if (!prepared.ok)
      throw new Error(
        `Wallet checkout returned ${prepared.status}: ${await prepared.text()}`,
      );
    const { data: quote } = await prepared.json();
    expect(Number(quote.amount)).toBe(25);
    const pay = {
      ...terms,
      operation: "pay",
      paymentIntentId: quote.paymentIntentId,
      operationKey: randomUUID(),
    };
    settle = () => request(accountsPath, json(f.buyer.headers, { data: pay }));
  } else {
    const invoice = await f.preparePayment();
    expect(Number(invoice.amount)).toBe(25);
    invoiceId = invoice.id;
    settle = () => f.webhook(invoice.id);
    const links =
      await f.ecommerce.order.ordersToBillingModulePaymentIntents.find(
        by("orderId", f.orderId),
      );
    expect(links).toMatchObject([
      {
        purchaseSnapshot: {
          amount: "25.00",
          orderAmount: "25",
          currencyId: f.currency.id,
        },
      },
    ]);
  }
  if (staged) {
    expect(await f.work.findByOrder(f.orderId)).toMatchObject({
      paid: null,
      deliveredAt: null,
    });
    await expect(
      f.subjects.orderWork.consumePayment({
        orderId: f.orderId,
        eventId: randomUUID(),
      }),
    ).rejects.toThrow(/payment event does not exist/i);
    expect(await f.crm.task.get(f.scope)).toMatchObject({
      stageId: "payment",
      status: "active",
      revision: acceptedTask.revision,
    });
    await expectOriginalPrivate();
  }
  const settlements = await Promise.all([settle(), settle()]);
  expect(settlements.map(({ status }) => status)).toEqual([200, 200]);
  if (!wallet) {
    const checks = await Promise.all([f.check(), f.check()]);
    expect(checks.map(({ ok }) => ok)).toEqual([true, true]);
  }
  expect(await f.getWork()).toMatchObject({
    paidFileId: result.id,
  });
  if (!staged) {
    return;
  }

  const work = (await f.work.findByOrder(f.orderId))!;
  const payment = work.paid!;
  expect(payment).toMatchObject({
    fileId: result.id,
    ...(wallet ? { transactionId: expect.any(String) } : { invoiceId }),
    currencyId: f.currency.id,
  });
  expect(Number(payment.price)).toBe(25);
  expect(work.deliveredAt).toBeTruthy();
  const paymentEvent = { orderId: f.orderId, eventId: payment.id };
  const completed = await f.crm.task.get(f.scope);
  expect(completed).toMatchObject({
    stageId: "file-delivery",
    status: "closed",
    outcome: "completed",
  });
  const paymentTransition = await f.crm.tasksToStages.byOperation(
    f.task.id,
    `order-payment:${payment.id}`,
  );
  expect(paymentTransition).toMatchObject({
    kind: "transitioned",
    actorKind: "system",
    status: "active",
    detail: {
      previousStageId: "payment",
      stageId: "file-delivery",
      evidence: { kind: "external-event", referenceId: payment.id },
    },
  });
  const deliveryTransition = await f.crm.tasksToStages.byOperation(
    f.task.id,
    `order-file-delivery:${payment.id}`,
  );
  expect(deliveryTransition).toMatchObject({
    kind: "transitioned",
    actorKind: "system",
    status: "closed",
    revision: completed.revision,
    detail: {
      stageId: "file-delivery",
      actionId: "issue-file",
      evidence: {
        kind: "file-access",
        orderId: f.orderId,
        grantId: result.originalFileId,
      },
    },
  });
  expect(deliveryTransition.revision).toBeGreaterThan(
    paymentTransition.revision,
  );

  expect((await settle()).status).toBe(200);
  if (wallet) {
    expect(
      Number(
        await f.billing.walletsToCurrencies.total(
          f.payerWalletId!,
          f.currency.id,
        ),
      ),
    ).toBe(75);
  }
  await f.subjects.orderWork.consumePayment(paymentEvent);
  expect(await f.crm.task.get(f.scope)).toMatchObject({
    stageId: completed.stageId,
    status: completed.status,
    revision: completed.revision,
  });
  expect(await f.getWork()).toMatchObject({
    state: "delivered",
    paidFileId: result.id,
    result: { id: result.originalFileId },
    deliveryStatus: "available",
  });
  expect(await f.work.findByOrder(f.orderId)).toMatchObject({
    deliveredAt: work.deliveredAt,
  });
  expect(
    await f.subjects.customerWork.listPendingWork({ taskId: f.task.id }),
  ).toHaveLength(0);
  const taskEvents = await f.crm.tasksToStages.find(by("taskId", f.task.id));
  expect(
    taskEvents.filter(
      ({ kind, detail }) =>
        detail.stageId === "file-delivery" &&
        (kind === "stage-entry" || kind === "customer-work-resumed"),
    ),
  ).toHaveLength(0);
  const notices = await f.subjects.modules.social.message.find(
    by("workReplyKey", `order-result:${result.originalFileId}`),
  );
  expect(notices).toMatchObject([
    {
      metadata: {
        customerWorkAttachments: [{ id: result.originalFileId }],
      },
    },
  ]);
  for (const path of originalPaths) {
    const read = await request(path, { headers: f.buyer.headers });
    expect(read.status).toBe(200);
    expect(await read.text()).toBe("original revised");
  }
  expect(
    (
      await request(
        protectedFileContentPath(f.buyer.id, first.originalFileId),
        {
          headers: f.buyer.headers,
        },
      )
    ).ok,
  ).toBe(false);
});

it("keeps a paid original private both during inspection and after entering a delivery stage without an agent decision", async () => {
  const f = await fixture("individual-service", 1, "after-inspection");
  await f.work.startServiceDiscussion({
    ...f.scope,
    orderId: f.orderId,
    customerId: f.buyer.id,
  });
  expect(await f.ecommerce.order.findById({ id: f.orderId })).toMatchObject({
    type: "history",
    status: "delivering",
  });
  await expect(f.checkout()).rejects.toThrow();
  const file = await f.work.publishResult({
    ...f.scope,
    orderId: f.orderId,
    customerId: f.buyer.id,
    actorId: f.manager.id,
    currencyId: f.currency.id,
    price: "25",
    operationKey: randomUUID(),
    original: {
      name: "original.png",
      mimeType: "image/png",
      bytes: Buffer.from("purchased original"),
    },
    preview: {
      name: "preview.jpg",
      mimeType: "image/jpeg",
      bytes: Buffer.from("preview"),
    },
  });
  expect((await f.accept(file.id)).status).toBe(200);
  const [invoice] = (await f.checkout()).billingModule.invoices;
  expect((await f.webhook(invoice.id)).status).toBe(200);
  expect((await f.check()).ok).toBe(true);
  const paid = (await f.work.findByOrder(f.orderId))!.paid!;
  const event = { orderId: f.orderId, eventId: paid.id };
  await f.subjects.orderWork.consumePayment(event);
  const inspection = await f.crm.task.get(f.scope);
  expect(inspection.stageId).toBe("inspection");
  expect(await f.getWork()).toMatchObject({
    state: "paid",
    deliveryStatus: "pending",
    result: null,
  });
  const content = `${f.route}/artifacts/${file.originalFileId}`;
  for (const method of ["GET", "HEAD"]) {
    const options = { method, headers: f.buyer.headers };
    const grantedContent = protectedFileContentPath(
      f.buyer.id,
      file.originalFileId,
    );
    expect((await request(content, options)).ok).toBe(false);
    expect((await request(grantedContent, options)).ok).toBe(false);
  }
  await f.crm.task.transition({
    ...f.scope,
    actorKind: "manager",
    actorId: f.manager.id,
    expectedRevision: inspection.revision,
    actionId: "verified",
    operationKey: randomUUID(),
    evidence: { kind: "manual", reason: "Checked" },
  });
  await f.subjects.orderWork.consumePayment(event);
  await f.subjects.orderWork.consumePayment(event);
  expect(await f.getWork()).toMatchObject({
    result: null,
    deliveryStatus: "pending",
  });
  expect((await request(content, { headers: f.buyer.headers })).ok).toBe(false);
  expect((await f.crm.task.get(f.scope)).revision).toBe(
    inspection.revision + 1,
  );
  const receiptId = (await f.work.findByOrder(f.orderId))!.receiptFileId!;
  const [notice, ...duplicates] = await f.subjects.modules.social.message.find(
    by("workReplyKey", `order-receipt:${paid.id}`),
  );
  expect(duplicates).toHaveLength(0);
  expect(notice?.metadata?.customerWorkAttachments).toEqual([
    expect.objectContaining({
      id: receiptId,
      name: `receipt-${f.orderId}.png`,
      mimeType: "image/png",
    }),
  ]);
  const receipt = await request(
    protectedFileContentPath(f.buyer.id, receiptId),
    { headers: f.buyer.headers },
  );
  expect(receipt.status).toBe(200);
  expect(receipt.headers.get("content-type")).toContain("image/png");
  expect(
    Buffer.from(await receipt.arrayBuffer())
      .subarray(0, 8)
      .toString("hex"),
  ).toBe("89504e470d0a1a0a");
});

it.each(["agent-followup", "agent-terminal", "agent-legacy"] as const)(
  "releases a paid original only on the assigned agent's decision (%s)",
  async (flow) => {
    const f = await fixture("individual-service", 1, flow);
    const conversations = f.subjects.customerWork;
    const channel = await conversations.ensureWorkspaceChannel(
      f.buyer.id,
      f.task,
    );
    const { social } = f.subjects.modules;
    const messages = async () => {
      const links = await social.threadsToMessages.find(
        by("threadId", channel.threadId),
      );
      return Promise.all(
        links.map(({ messageId }) =>
          social.message.findById({ id: messageId }),
        ),
      );
    };
    const notices = async () =>
      (await messages()).filter((entry) =>
        entry?.workReplyKey?.startsWith("order-payment:"),
      );
    const file = await f.work.publishResult({
      ...f.scope,
      orderId: f.orderId,
      customerId: f.buyer.id,
      actorId: f.manager.id,
      currencyId: f.currency.id,
      price: "25",
      operationKey: randomUUID(),
      original: {
        name: "original.png",
        mimeType: "image/png",
        bytes: Buffer.from("original"),
      },
      preview: {
        name: "preview.jpg",
        mimeType: "image/jpeg",
        bytes: Buffer.from("preview"),
      },
    });
    expect((await f.accept(file.id)).ok).toBe(true);
    expect(await f.crm.task.get(f.scope)).toMatchObject({
      stageId: "payment",
      assigneeId: f.supportAgent,
    });
    const checkoutMessages = (await messages()).filter((message) =>
      message?.workReplyKey?.startsWith("order-checkout:"),
    );
    expect(
      checkoutMessages.some(
        (message) => message?.interaction?.inline_keyboard?.length,
      ),
    ).toBe(true);
    await conversations.execute(f.buyer.id, {
      operation: "message",
      ...f.scope,
      text: "I already paid, what is the status?",
      operationKey: randomUUID(),
    });
    const [question] = await conversations.listPendingWork({
      taskId: f.task.id,
    });
    expect(question.assigneeId).toBe(f.supportAgent);
    async function dispatchReply(
      input: typeof question,
      answer: string,
      serverStatus: string,
      tx?: Parameters<Parameters<typeof f.db.transaction>[0]>[0],
      decision?: "reply" | "send" | "foreign",
    ) {
      const oldKey = process.env.OPEN_AI_API_KEY;
      process.env.OPEN_AI_API_KEY = "test-payment-conversation";
      const http = jest
        .spyOn(globalThis, "fetch")
        .mockImplementation(async (url, init) => {
          const payload = JSON.parse(String(init?.body));
          if (decision) {
            expect(String(url)).toBe("https://api.openai.com/v1/responses");
            expect(JSON.stringify(payload.input)).toContain(serverStatus);
            expect(payload.tools).toContainEqual(
              expect.objectContaining({
                type: "function",
                name: "deliver_order_file",
              }),
            );
            const output =
              decision === "reply"
                ? [
                    {
                      type: "message",
                      role: "assistant",
                      content: [{ type: "output_text", text: answer }],
                    },
                  ]
                : [
                    {
                      type: "function_call",
                      id: "fc_fixture",
                      call_id: "call_fixture",
                      name: "deliver_order_file",
                      arguments:
                        decision === "send"
                          ? "{}"
                          : JSON.stringify({ fileId: "foreign-file" }),
                    },
                  ];
            return Response.json({
              id: "resp_fixture",
              status: "completed",
              output,
              usage: { input_tokens: 10, output_tokens: 5 },
            });
          }
          expect(String(url)).toBe(
            "https://api.openai.com/v1/chat/completions",
          );
          expect(payload.tools).toBeUndefined();
          expect(payload.messages).toContainEqual(
            expect.objectContaining({
              role: "system",
              content: expect.stringContaining(serverStatus),
            }),
          );
          return Response.json({
            id: "fixture",
            choices: [{ message: { content: answer } }],
            usage: { prompt_tokens: 10, completion_tokens: 5 },
          });
        });
      const rollback = new Error("Rollback simulated agent reply");
      try {
        const result = await (tx ?? f.db)
          .transaction((replyTx) =>
            withConsistencyDatabase(replyTx, async () => {
              const worker = createWorker(createAppAssembly());
              const retryPublication =
                decision === "send" && flow === "agent-terminal";
              const orderService = Object.getPrototypeOf(
                f.subjects.orderWork,
              ) as typeof f.subjects.orderWork;
              const publication = retryPublication
                ? jest
                    .spyOn(orderService, "finishAgentFileStage")
                    .mockImplementationOnce(async () => {
                      throw new Error("CRM history write was rolled back", {
                        cause: Object.assign(new Error("deadlock detected"), {
                          code: "40P01",
                        }),
                      });
                    })
                : undefined;
              let result: Awaited<ReturnType<typeof worker.dispatch>>;
              try {
                result = await worker.dispatch(input);
                if (publication) {
                  expect(publication).toHaveBeenCalledTimes(2);
                }
              } finally {
                publication?.mockRestore();
              }
              expect(result.state).toBe(
                decision === "foreign" ? "failed" : "delivered",
              );
              expect(await worker.dispatch(input)).toEqual(result);
              expect(http).toHaveBeenCalledTimes(1);
              const replies = await messages();
              if (decision === "send") {
                const order = (await f.work.findByOrder(f.orderId))!;
                expect(order.resultFileId).toBe(file.originalFileId);
                expect(order.deliveredAt).toBeTruthy();
                const delivered = replies.filter(
                  (message) =>
                    message?.workReplyKey ===
                    `order-file-delivery:${order.paid!.id}`,
                );
                expect(delivered).toHaveLength(1);
                expect(delivered[0]?.metadata?.orderResultFileId).toBe(
                  file.originalFileId,
                );
                expect(delivered[0]?.metadata?.customerWorkAttachments).toEqual(
                  [
                    expect.objectContaining({
                      id: file.originalFileId,
                      name: "original.png",
                    }),
                  ],
                );
                for (const method of ["GET", "HEAD"] as const) {
                  const artifact = await f.subjects.orderWork.artifact(
                    f.buyer.id,
                    f.orderId,
                    file.originalFileId,
                    method,
                  );
                  expect(artifact.bytes.toString()).toBe("original");
                  await expect(
                    f.subjects.orderWork.artifact(
                      f.stranger.id,
                      f.orderId,
                      file.originalFileId,
                      method,
                    ),
                  ).rejects.toThrow();
                }
                const latest = await f.crm.task.get(f.scope);
                expect(latest.status).toBe(
                  flow === "agent-terminal" ? "closed" : "active",
                );
                const purchase = await f.ecommerce.order.findById({
                  id: f.orderId,
                });
                expect(purchase?.status).toBe(
                  flow === "agent-terminal" ? "completed" : "delivered",
                );
                await f.subjects.ecommerceOrderProceed({
                  subjectId: f.buyer.id,
                });
                expect(
                  (await f.ecommerce.order.findById({ id: f.orderId }))?.status,
                ).toBe(purchase?.status);
                if (flow === "agent-terminal") {
                  expect(latest.outcome).toBe("completed");
                  await expect(
                    conversations.execute(f.buyer.id, {
                      ...f.scope,
                      operation: "message",
                      operationKey: randomUUID(),
                      text: "Есть ещё вопрос",
                    }),
                  ).rejects.toThrow("The task is closed");
                  expect(await messages()).toHaveLength(replies.length);
                }
                if (flow === "agent-legacy") {
                  expect(latest.stageId).toBe("followup");
                  const queued = await conversations.listPendingWork({
                    taskId: f.task.id,
                  });
                  expect(queued).toContainEqual(
                    expect.objectContaining({ assigneeId: f.nextAgent }),
                  );
                }
              } else {
                if (decision !== "foreign") {
                  expect(
                    replies.some((message) => message?.description === answer),
                  ).toBe(true);
                }
                expect(
                  (await f.work.findByOrder(f.orderId))!.resultFileId,
                ).toBeNull();
              }
              throw rollback;
            }),
          )
          .catch((error: unknown) => {
            if (error !== rollback) {
              throw error;
            }
            return error;
          });
        expect(result).toBe(rollback);
      } finally {
        http.mockRestore();
        if (oldKey === undefined) {
          delete process.env.OPEN_AI_API_KEY;
        } else {
          process.env.OPEN_AI_API_KEY = oldKey;
        }
      }
    }
    const chat = await conversations.contextForRun(question);
    expect(chat.messages).toContainEqual({
      role: "system",
      content: expect.stringContaining("Payment is pending"),
    });
    expect((await f.crm.task.get(f.scope)).stageId).toBe("payment");
    expect(await notices()).toHaveLength(0);
    await dispatchReply(
      question,
      "Payment has not been confirmed.",
      "Payment is pending",
    );
    await conversations.ack({ eventId: question.eventId });
    const invoice = await f.preparePayment();
    expect(await notices()).toHaveLength(0);
    // Keep this settlement private to the simulated worker until both dispatches finish.
    await f.db.transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        await f.ecommerce.order.paymentIntent.settlePayment({
          invoiceId: invoice.id,
          provider: "dummy",
          amount: invoice.amount,
        });
        const order = await f.ecommerce.order.findById({ id: f.orderId });
        if (!order) {
          throw new Error("Fixture order is missing");
        }
        await f.ecommerce.order.completePaymentStatus({
          id: order.id,
          expectedStatus: order.status,
          expectedUpdatedAt: order.updatedAt,
          onPaymentSucceeded: async () => {},
        });
        const paid = (await f.work.findByOrder(f.orderId))!.paid!;
        const event = { orderId: f.orderId, eventId: paid.id };
        await f.subjects.orderWork.consumePayment(event);
        const after = await f.crm.task.get(f.scope);
        const expectedStage = {
          "agent-terminal": "payment",
          "agent-followup": "followup",
          "agent-legacy": "file-delivery",
        }[flow];
        const responsible =
          flow === "agent-followup" ? f.nextAgent : f.supportAgent;
        expect(after).toMatchObject({
          status: "active",
          stageId: expectedStage,
          assigneeId: responsible,
        });
        const [notice] = await notices();
        expect(notice?.metadata?.orderPayment).toMatchObject({
          orderId: f.orderId,
          invoiceId: invoice.id,
          paymentIntentId: paid.paymentIntentId,
        });
        const [pending] = await conversations.listPendingWork({
          taskId: f.task.id,
        });
        expect(pending.assigneeId).toBe(responsible);
        const context = await conversations.contextForRun(pending);
        expect(context.messages).toContainEqual({
          role: "system",
          content: expect.stringContaining("confirmed payment"),
        });
        await dispatchReply(
          pending,
          "Your original is paid. I will review it.",
          "confirmed payment",
          tx,
          "reply",
        );
        await dispatchReply(pending, "", "confirmed payment", tx, "foreign");
        await dispatchReply(pending, "", "confirmed payment", tx, "send");
        await conversations.ack({ eventId: pending.eventId });
        await f.subjects.orderWork.consumePayment(event);
        const delivered = await messages();
        const work = await f.work.findByOrder(f.orderId);
        const receipts = delivered.filter(
          (message) => message?.workReplyKey === `order-receipt:${paid.id}`,
        );
        expect(receipts).toHaveLength(1);
        expect(receipts[0]?.metadata?.customerWorkAttachments).toEqual([
          expect.objectContaining({
            id: work!.receiptFileId,
            name: `receipt-${f.orderId}.png`,
            mimeType: "image/png",
          }),
        ]);
        expect(await notices()).toHaveLength(1);
        expect(
          await conversations.listPendingWork({ taskId: f.task.id }),
        ).toHaveLength(0);
        expect((await f.crm.task.get(f.scope)).revision).toBe(after.revision);
      }),
    );
  },
);

it("freezes the accepted file for payment, survives an interrupted worker, and protects GET and HEAD", async () => {
  const f = await fixture("individual-service", 1, "direct");
  await expect(f.checkout()).rejects.toThrow(/order is not awaiting payment/i);
  const publish = (version: number) =>
    f.work.publishResult({
      ...f.scope,
      orderId: f.orderId,
      customerId: f.buyer.id,
      actorId: f.manager.id,
      currencyId: f.currency.id,
      price: "25",
      operationKey: randomUUID(),
      original: {
        name: `cover-${version}.png`,
        mimeType: "image/png",
        bytes: Buffer.from(`original ${version}`),
      },
      preview: {
        name: `preview-${version}.jpg`,
        mimeType: "image/jpeg",
        bytes: Buffer.from(`preview ${version}`),
      },
    });
  const second = await publish(2);
  const first = await publish(1);
  expect(first.id).not.toBe(second.id);
  const storeFile = (
    actor: string,
    fileId: string,
    storeId = f.scope.storeId,
  ) =>
    `${orderWorkPath(actor, f.orderId)}/artifacts/${fileId}?storeId=${storeId}`;
  for (const [file, body] of [
    [first, "preview 1"],
    [second, "preview 2"],
  ] as const) {
    const response = await request(
      storeFile(f.manager.id, file.previewFileId),
      { headers: f.manager.headers },
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(body);
  }
  expect(
    (
      await request(storeFile(f.manager.id, first.originalFileId), {
        headers: f.manager.headers,
      })
    ).status,
  ).toBe(404);
  expect(
    (
      await request(storeFile(f.stranger.id, first.previewFileId), {
        headers: f.stranger.headers,
      })
    ).ok,
  ).toBe(false);
  expect(
    (
      await request(
        storeFile(f.manager.id, first.previewFileId, randomUUID()),
        { headers: f.manager.headers },
      )
    ).ok,
  ).toBe(false);
  expect((await f.accept(first.id)).status).toBe(200);
  const acceptedTask = await f.crm.task.get(f.scope);
  expect(acceptedTask.stageId).toBe("payment");
  for (const method of ["GET", "HEAD"]) {
    const original = await request(
      `${f.route}/artifacts/${first.originalFileId}`,
      { method, headers: f.buyer.headers },
    );
    expect(original.ok).toBe(false);
  }
  await expect(
    f.subjects.orderWork.consumePayment({
      orderId: f.orderId,
      eventId: randomUUID(),
    }),
  ).rejects.toThrow(/payment event does not exist/i);
  const invoice = await f.preparePayment();
  expect(invoice.status).toBe("draft");
  const payment = {
    ...f.scope,
    orderId: f.orderId,
    customerId: f.buyer.id,
    currencyId: f.currency.id,
    price: "25.00000000",
    fileId: first.id,
  };
  const [legacyIntent] = await f.db
    .insert(PaymentIntent)
    .values({
      amount: 25,
      status: "succeeded",
      checkoutCurrencyId: f.currency.id,
      checkoutMetadata: {
        ecommerceModule: {
          orders: [{ id: f.orderId, orderWork: payment }, { id: randomUUID() }],
        },
      },
    })
    .returning();
  const legacyInvoice = await f.billing.invoice.create({
    data: { amount: 25, status: "paid", provider: "dummy" },
  });
  await f.billing.paymentIntentsToInvoices.create({
    data: { paymentIntentId: legacyIntent.id, invoiceId: legacyInvoice.id },
  });
  await f.ecommerce.order.ordersToBillingModulePaymentIntents.create({
    data: { orderId: f.orderId, billingModulePaymentIntentId: legacyIntent.id },
  });
  expect((await f.check()).status).toBe(409);
  expect((await f.work.findByOrder(f.orderId))?.paid).toBeNull();
  expect((await f.accept(second.id)).status).toBe(409);
  // Run the fallback consumer before the API observer can see the paid event.
  await f.db.transaction((database) =>
    withConsistencyDatabase(database, async () => {
      await f.ecommerce.order.paymentIntent.settlePayment({
        invoiceId: invoice.id,
        provider: "dummy",
        amount: invoice.amount,
      });
      const order = await f.ecommerce.order.findById({ id: f.orderId });
      if (!order) {
        throw new Error("Fixture order missing");
      }
      await f.ecommerce.order.completePaymentStatus({
        id: order.id,
        expectedStatus: order.status,
        expectedUpdatedAt: order.updatedAt,
        onPaymentSucceeded: async () => {},
      });
      const before = await f.work.findByOrder(f.orderId);
      expect(before?.paid).toMatchObject({
        fileId: first.id,
        invoiceId: invoice.id,
      });
      expect(before?.deliveredAt).toBeNull();
      await expect(
        f.subjects.ecommerceCatalog.mutate(
          {
            entity: "products",
            method: "DELETE",
            data: {},
            id: f.product.id,
            subjectId: f.manager.id,
          },
          () => f.ecommerce.product.delete({ id: f.product.id }),
        ),
      ).rejects.toThrow("archived");
      await f.subjects.ecommerceCatalog.mutate(
        {
          entity: "stores-to-products",
          method: "PATCH",
          data: { variant: "hidden" },
          id: f.offer.id,
          subjectId: f.manager.id,
        },
        () =>
          f.ecommerce.storesToProducts.update({
            id: f.offer.id,
            data: { variant: "hidden" },
          }),
      );
      const channel = f.subjects.modules.broadcast.channel;
      const eventChannel = await channel.findOrCreate({
        data: { slug: "order-work-payments", title: "Order work payments" },
      });
      const key = `order-work-payment:${before!.paid!.id}`;
      await f.work.publishPaymentEvents(eventChannel.entity.id);
      const [interrupted] = await channel.queue.reserve({
        channelId: eventChannel.entity.id,
        concurrency: 30,
        leaseSeconds: 60,
        schedule: {
          keys: [key],
          select: (states) =>
            states.map((state) => ({ key, previous: state.receipt })),
        },
      });
      expect(interrupted).toBeDefined();
      cleanup.push(() =>
        f.db
          .delete(BroadcastMessage)
          .where(eq(BroadcastMessage.id, interrupted.id)),
      );
      expect(await channel.queue.start(interrupted)).toBe(true);
      await createWorker(createAppAssembly()).consumePayments();
      expect((await f.work.findByOrder(f.orderId))?.deliveredAt).toBeNull();

      // Expire the stopped worker's lease without waiting for wall clock time.
      await database
        .update(BroadcastDelivery)
        .set({ leaseUntil: new Date(0) })
        .where(
          and(
            eq(BroadcastDelivery.channelId, interrupted.channelId),
            eq(BroadcastDelivery.deliveryKey, key),
            eq(BroadcastDelivery.receipt, interrupted.receipt),
          ),
        );
      await createWorker(createAppAssembly()).consumePayments();
      const [recovered] = await channel.queue.states(eventChannel.entity.id, [
        key,
      ]);
      expect(recovered.finishedAt).toBeInstanceOf(Date);
      expect(recovered.receipt).not.toBe(interrupted.receipt);
      expect(await channel.queue.acknowledge(interrupted)).toBe(false);
      await createWorker(createAppAssembly()).consumePayments();
    }),
  );
  const view = await f.getWork();
  const finished = await f.crm.task.get(f.scope);
  expect(finished).toMatchObject({
    stageId: "file-delivery",
    status: "active",
    revision: acceptedTask.revision + 1,
  });
  const confirmed = (await f.work.findByOrder(f.orderId))!.paid!;
  await f.subjects.orderWork.consumePayment({
    orderId: f.orderId,
    eventId: confirmed.id,
  });
  expect((await f.crm.task.get(f.scope)).revision).toBe(finished.revision);
  expect(view).toMatchObject({
    paidFileId: first.id,
    result: null,
    state: "paid",
  });
  expect(view.receipt).toBeTruthy();
  for (const artifact of [view.receipt!]) {
    const read = await request(artifact.path, { headers: f.buyer.headers });
    expect(read.status).toBe(200);
    expect(read.headers.get("Cache-Control")).toBe("private, no-store");
    expect(
      (
        await request(artifact.path, {
          method: "HEAD",
          headers: f.buyer.headers,
        })
      ).status,
    ).toBe(200);
    for (const method of ["GET", "HEAD"]) {
      expect((await request(artifact.path, { method })).ok).toBe(false);
      expect(
        (await request(artifact.path, { method, headers: f.stranger.headers }))
          .ok,
      ).toBe(false);
      const strangerPath = artifact.path.replace(f.buyer.id, f.stranger.id);
      expect(
        (await request(strangerPath, { method, headers: f.stranger.headers }))
          .ok,
      ).toBe(false);
      expect(
        (
          await request(`/api/file-storage/files/${artifact.id}/content`, {
            method,
            headers: operator(),
          })
        ).ok,
      ).toBe(false);
      const granted = await request(
        protectedFileContentPath(f.buyer.id, artifact.id),
        {
          method,
          headers: f.buyer.headers,
        },
      );
      expect(granted.ok).toBe(true);
      expect(granted.headers.get("cache-control")).toContain("no-store");
      const denied = await request(
        protectedFileContentPath(f.stranger.id, artifact.id),
        {
          method,
          headers: f.stranger.headers,
        },
      );
      expect(denied.ok).toBe(false);
      expect((await request(`/public/${artifact.id}`, { method })).ok).toBe(
        false,
      );
    }
  }
  for (const file of [first, second]) {
    for (const method of ["GET", "HEAD"]) {
      const options = { method, headers: f.buyer.headers };
      expect(
        (await request(f.route + "/artifacts/" + file.originalFileId, options))
          .ok,
      ).toBe(false);
      expect(
        (
          await request(
            protectedFileContentPath(f.buyer.id, file.originalFileId),
            options,
          )
        ).ok,
      ).toBe(false);
    }
  }
});

it("records the physical status in order and CRM and deduplicates handing it over", async () => {
  const f = await fixture("physical-order");
  expect(await f.crm.tasksToStages.stageStates(f.task.id)).toMatchObject({
    initial: "current",
    payment: "pending",
    delivery: "pending",
  });
  const [invoice] = (await f.checkout()).billingModule.invoices;
  expect((await f.webhook(invoice.id)).status).toBe(200);
  expect((await f.check()).ok).toBe(true);
  await createWorker(createAppAssembly()).consumePayments();
  expect(await f.crm.tasksToStages.stageStates(f.task.id)).toMatchObject({
    initial: "completed",
    payment: "pending",
    delivery: "current",
  });
  const managerRoute = orderWorkPath(f.manager.id, f.orderId) + "/fulfillment";
  const workerRoute = orderWorkPath(f.stranger.id, f.orderId) + "/fulfillment";
  const prepare = {
    ...f.scope,
    stage: "preparing",
    operationKey: randomUUID(),
  };
  const denied = await request(
    f.route + "/fulfillment",
    json(f.buyer.headers, prepare),
  );
  expect(denied.ok).toBe(false);
  const preparation = await request(
    managerRoute,
    json(f.manager.headers, prepare),
  );
  if (!preparation.ok) {
    throw new Error(
      `Preparing physical order returned ${preparation.status}: ${await preparation.text()}`,
    );
  }
  const prepared = await f.crm.task.get(f.scope);
  expect(prepared.stageId).toBe("shipping");
  expect(
    (await request(managerRoute, json(f.manager.headers, prepare))).status,
  ).toBe(200);
  expect((await f.crm.task.get(f.scope)).revision).toBe(prepared.revision);
  expect((await f.ecommerce.order.findById({ id: f.orderId }))?.status).toBe(
    "packaging",
  );
  const packing = await f.crm.task.get(f.scope);
  expect(packing.stageId).toBe("shipping");
  await f.subjects.module.subjectsToEcommerceModuleStores.create({
    data: {
      subjectId: f.stranger.id,
      ecommerceModuleStoreId: f.scope.storeId,
      variant: "crm-worker",
    },
  });
  await f.crm.task.assign({
    ...f.scope,
    actorId: f.manager.id,
    expectedRevision: packing.revision,
    assigneeId: f.stranger.id,
    assigneeKind: "human",
    operationKey: randomUUID(),
  });
  const ship = {
    ...f.scope,
    stage: "in-transit",
    trackingNumber: "TEST-418",
    operationKey: randomUUID(),
  };
  expect(
    (await request(managerRoute, json(f.manager.headers, ship))).status,
  ).toBe(403);
  expect(
    (await request(workerRoute, json(f.stranger.headers, ship))).status,
  ).toBe(200);
  expect((await f.crm.task.get(f.scope)).stageId).toBe("carrier");
  expect((await f.getWork()).trackingNumber).toBe("TEST-418");
  const handoff = {
    ...f.scope,
    stage: "delivered",
    carrierEvidenceId: "TEST-HANDOFF-418",
    operationKey: randomUUID(),
  };
  const delivered = await request(
    workerRoute,
    json(f.stranger.headers, handoff),
  );
  const duplicate = await request(
    workerRoute,
    json(f.stranger.headers, handoff),
  );
  expect([delivered.status, duplicate.status]).toEqual([200, 200]);
  expect(await delivered.json()).toEqual(await duplicate.json());
  expect((await f.getWork()).state).toBe("delivered");
  expect((await f.ecommerce.order.findById({ id: f.orderId }))?.status).toBe(
    "completed",
  );
  expect((await f.work.findByOrder(f.orderId))?.fulfillment).toHaveLength(3);
  expect((await f.crm.task.get(f.scope)).status).toBe("closed");
});

it("withdraws an existing public receipt and publishes the verified copy only for its buyer", async () => {
  const { mkdir, mkdtemp, readFile, rm, unlink, writeFile } =
    await import("node:fs/promises");
  const f = await fixture("physical-order");
  const order = await f.ecommerce.order.create({
    data: { type: "history", status: "paid" },
  });
  const { file } = f.subjects.modules.fileStorage;
  await f.subjects.module.subjectsToEcommerceModuleOrders.create({
    data: { subjectId: f.buyer.id, ecommerceModuleOrderId: order.id },
  });
  const folder = "file-storage/static";
  const name = `issue418-receipt-${randomUUID()}.png`;
  const pathname = `apps/api/public/${folder}/${name}`;
  const publicPath = `/public/${folder}/${name}`;
  const bytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  );
  await mkdir(`apps/api/public/${folder}`, { recursive: true });
  await writeFile(pathname, bytes);
  const alias = await file.create({
    data: {
      file: `/public/${folder}/${name}`,
      adminTitle: "Ordinary metadata for the same object",
      mimeType: "image/png",
      extension: "png",
      size: bytes.length,
    },
  });
  cleanup.push(() =>
    f.db.delete(PublicFile).where(eq(PublicFile.id, alias.id)),
  );
  const source = await file.create({
    data: {
      file: `/${folder}/${name}`,
      adminTitle: "Public receipt migration fixture",
      mimeType: "image/png",
      extension: "png",
      size: bytes.length,
    },
  });
  await f.ecommerce.ordersToFileStorageModuleFiles.create({
    data: {
      orderId: order.id,
      fileStorageModuleFileId: source.id,
      variant: "receipt-default",
    },
  });
  cleanup.push(async () => {
    const copy = await file.privateContent.findByLegacyOrigin(source.id);
    await f.ecommerce.order.delete({ id: order.id });
    await f.db.delete(PublicFile).where(eq(PublicFile.id, source.id));
    if (copy) {
      await file.privateContent.delete({ id: copy.id });
    }
    await unlink(pathname).catch(() => undefined);
  });
  for (const method of ["GET", "HEAD"]) {
    expect((await request(publicPath, { method })).status).toBe(404);
    for (const { id } of [source, alias]) {
      expect(
        (
          await request(`/api/file-storage/files/${id}/content`, {
            method,
            headers: operator(),
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await request(`/api/file-storage/files/${id}`, {
            method,
            headers: operator(),
          })
        ).status,
      ).toBe(404);
    }
  }
  const dump = file.repository.configuration.repository.dump;
  const seedDirectory = dump.directory;
  const temporaryDirectory = await mkdtemp(join(tmpdir(), "sps-order-dump-"));
  file.configureCommerceReceiptGuard((files) =>
    f.work.protectedReceiptFileIds(files),
  );
  try {
    dump.directory = temporaryDirectory;
    const result = await file.dump();
    expect(result.dumps.length).toBeGreaterThan(0);
    expect(result.dumps.map(({ id }) => id)).not.toContain(source.id);
    expect(result.dumps.map(({ id }) => id)).not.toContain(alias.id);
  } finally {
    dump.directory = seedDirectory;
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
  const migration = f.subjects.orderWork.legacyReceipts;
  const dryRun = await migration.migrate(source.id, false);
  expect(dryRun).toMatchObject({ status: "ready", size: bytes.length });
  await expect(readFile(pathname)).resolves.toEqual(bytes);
  const published = await migration.migrate(source.id, true);
  expect(published).toMatchObject({
    status: "migrated",
    digest: dryRun.digest,
    size: bytes.length,
  });
  await expect(readFile(pathname)).rejects.toMatchObject({ code: "ENOENT" });
  await expect(migration.migrate(source.id, true)).resolves.toEqual(published);
  const [receipt] = await f.subjects.orderWork.publishedReceipts(
    f.buyer.id,
    order.id,
  );
  const protectedResult = await request(receipt.path, {
    headers: f.buyer.headers,
  });
  expect(protectedResult.status).toBe(200);
  expect(Buffer.from(await protectedResult.arrayBuffer())).toEqual(bytes);
  const denied = await request(
    receipt.path.replace(f.buyer.id, f.stranger.id),
    { headers: f.stranger.headers },
  );
  expect(denied.ok).toBe(false);
  expect((await request(publicPath)).status).toBe(404);

  const orphanName = `issue418-orphan-${randomUUID()}.png`;
  const orphanPath = `apps/api/public/${folder}/${orphanName}`;
  await writeFile(orphanPath, bytes);
  const orphan = await file.create({
    data: {
      file: `/${folder}/${orphanName}`,
      adminTitle: `Ecommerce Module | Order ${randomUUID()} | Receipt`,
      mimeType: "image/png",
      extension: "png",
      size: bytes.length,
    },
  });
  const held = await migration.migrate(orphan.id, true);
  cleanup.push(async () => {
    await f.db.delete(PublicFile).where(eq(PublicFile.id, orphan.id));
    await file.privateContent.delete({ id: held.privateFileId! });
    await unlink(orphanPath).catch(() => undefined);
  });
  expect(held).toMatchObject({ status: "quarantined", digest: dryRun.digest });
  await expect(readFile(orphanPath)).rejects.toMatchObject({ code: "ENOENT" });
  await expect(migration.migrate(orphan.id, true)).resolves.toEqual(held);
  const orphanArtifact =
    orderWorkPath(f.buyer.id, order.id) + `/artifacts/${held.privateFileId}`;
  expect((await request(orphanArtifact, { headers: f.buyer.headers })).ok).toBe(
    false,
  );
});
